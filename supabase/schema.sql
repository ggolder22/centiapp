-- CentiApp · esquema completo de la base de datos.
-- Para un proyecto de Supabase nuevo: pegar todo en SQL Editor y ejecutar (Run).
-- Es idempotente: se puede volver a correr sin romper nada.

-- ── projects ────────────────────────────────────────────────────────────────
create table if not exists public.projects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  name        text not null,
  description text,
  budget      numeric(14,2),
  status      text not null default 'activo' check (status in ('activo', 'pausado', 'finalizado')),
  created_at  timestamptz not null default now()
);

-- ── transactions: ingresos y gastos (débito, efectivo, transferencias) ──────
create table if not exists public.transactions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  type         text not null check (type in ('income', 'expense')),
  amount       numeric(14,2) not null check (amount > 0),
  currency     text not null default 'ARS',
  category     text not null,
  description  text,
  merchant     text,
  date         date not null default current_date,
  project_id   uuid references public.projects on delete set null,
  source       text not null default 'manual',      -- 'manual' | 'email'
  source_ref   text,                                -- id único del aviso (evita duplicados)
  needs_review boolean not null default false,
  created_at   timestamptz not null default now(),
  unique (user_id, source_ref)
);
create index if not exists transactions_user_date_idx on public.transactions (user_id, date desc);
create index if not exists transactions_project_idx on public.transactions (project_id);

-- ── tasks: Asistente de Prioridades ─────────────────────────────────────────
create table if not exists public.tasks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  title      text not null,
  urgent     boolean,
  important  boolean,
  quadrant   text check (quadrant in ('q1', 'q2', 'q3', 'q4')),
  status     text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  pomodoros  int not null default 0,
  created_at timestamptz not null default now()
);

-- ── credit_cards ────────────────────────────────────────────────────────────
create table if not exists public.credit_cards (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  name        text not null,
  last4       text,
  closing_day int  not null default 25 check (closing_day between 1 and 31),
  due_day     int  not null default 5  check (due_day between 1 and 31),
  created_at  timestamptz not null default now(),
  unique (user_id, last4)
);

-- ── card_purchases: un consumo con tarjeta (las cuotas se calculan en la app) ─
create table if not exists public.card_purchases (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  card_id       uuid not null references public.credit_cards on delete cascade,
  merchant      text not null,
  description   text,
  category      text not null default 'Otro gasto',
  amount        numeric(14,2) not null check (amount > 0),  -- monto TOTAL de la compra
  currency      text not null default 'ARS',
  installments  int  not null default 1 check (installments >= 1),
  purchase_date date not null,
  source        text not null default 'manual',
  source_ref    text,
  needs_review  boolean not null default false,
  created_at    timestamptz not null default now(),
  unique (user_id, source_ref)
);

-- ── merchant_rules: comercio → categoría, aprendidas al revisar ─────────────
create table if not exists public.merchant_rules (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  pattern    text not null,
  category   text not null,
  label      text,               -- descripción a usar (ej. "Alquiler - Juan Pérez")
  created_at timestamptz not null default now(),
  unique (user_id, pattern)
);
alter table public.merchant_rules add column if not exists label text;

-- ── RLS: cada usuario ve y modifica solo sus filas ──────────────────────────
do $$
declare t text;
begin
  foreach t in array array['projects', 'transactions', 'tasks', 'credit_cards', 'card_purchases', 'merchant_rules']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;
