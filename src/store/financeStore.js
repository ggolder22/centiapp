import { create } from 'zustand'
import { supabase } from '../core/supabase'
import { buildInstallments } from '../shared/lib/cardSchedule'
import { ingestEmail } from '../shared/lib/ingest'
import { normalizeMerchant } from '../shared/lib/santanderParser'

const CATEGORIES_INCOME = ['Sueldo', 'Docencia', 'Marketing', 'Programación', 'Automatización', 'Freelance', 'Inversión', 'Otro ingreso']
const CATEGORIES_EXPENSE = ['Vivienda', 'Comida', 'Transporte', 'Salud', 'Educación', 'Entretenimiento', 'Servicios', 'Proyectos', 'Otro gasto']

export const CATEGORIES = { income: CATEGORIES_INCOME, expense: CATEGORIES_EXPENSE }

const today = () => new Date().toISOString().slice(0, 10)
const isARS = (row) => (row.currency ?? 'ARS') === 'ARS'

export const useFinanceStore = create((set, get) => ({
  transactions: [],
  cards: [],
  cardPurchases: [],
  loading: false,

  // ── Carga ────────────────────────────────────────────────────────────────
  fetchFinance: async () => {
    set({ loading: true })
    const [tx, cards, purchases] = await Promise.all([
      supabase.from('transactions').select('*').order('date', { ascending: false }),
      supabase.from('credit_cards').select('*').order('created_at'),
      supabase.from('card_purchases').select('*').order('purchase_date', { ascending: false }),
    ])
    set({
      ...(!tx.error && { transactions: tx.data }),
      ...(!cards.error && { cards: cards.data }),
      ...(!purchases.error && { cardPurchases: purchases.data }),
      loading: false,
    })
  },

  // ── Transacciones ────────────────────────────────────────────────────────
  addTransaction: async (tx) => {
    const { data: { user } } = await supabase.auth.getUser()
    const { data, error } = await supabase
      .from('transactions')
      .insert({ ...tx, user_id: user.id })
      .select()
      .single()
    if (!error) set((s) => ({ transactions: [data, ...s.transactions] }))
  },

  updateTransaction: async (id, updates) => {
    const { data, error } = await supabase
      .from('transactions')
      .update(updates)
      .eq('id', id)
      .select()
      .single()
    if (!error) set((s) => ({
      transactions: s.transactions
        .map((t) => (t.id === id ? data : t))
        .sort((a, b) => b.date.localeCompare(a.date)),
    }))
    return { error }
  },

  deleteTransaction: async (id) => {
    const { error } = await supabase.from('transactions').delete().eq('id', id)
    if (!error) set((s) => ({ transactions: s.transactions.filter((t) => t.id !== id) }))
  },

  // ── Tarjetas ─────────────────────────────────────────────────────────────
  addCard: async (card) => {
    const { data, error } = await supabase.from('credit_cards').insert(card).select().single()
    if (!error) set((s) => ({ cards: [...s.cards, data] }))
    return { error }
  },

  updateCard: async (id, updates) => {
    const { data, error } = await supabase.from('credit_cards').update(updates).eq('id', id).select().single()
    if (!error) set((s) => ({ cards: s.cards.map((c) => (c.id === id ? data : c)) }))
    return { error }
  },

  deleteCard: async (id) => {
    const { error } = await supabase.from('credit_cards').delete().eq('id', id)
    if (!error) set((s) => ({
      cards: s.cards.filter((c) => c.id !== id),
      cardPurchases: s.cardPurchases.filter((p) => p.card_id !== id),
    }))
  },

  addCardPurchase: async (purchase) => {
    const { data, error } = await supabase.from('card_purchases').insert(purchase).select().single()
    if (!error) set((s) => ({ cardPurchases: [data, ...s.cardPurchases] }))
    return { error }
  },

  deleteCardPurchase: async (id) => {
    const { error } = await supabase.from('card_purchases').delete().eq('id', id)
    if (!error) set((s) => ({ cardPurchases: s.cardPurchases.filter((p) => p.id !== id) }))
  },

  // ── Emails y revisión ────────────────────────────────────────────────────
  importEmail: async (text) => {
    const { data: { user } } = await supabase.auth.getUser()
    const result = await ingestEmail(supabase, user.id, { body: text })
    if (result.status === 'created') await get().fetchFinance()
    return result
  },

  /**
   * Confirma un movimiento pendiente (categoría + descripción) y aprende la regla
   * del comercio/destinatario para los próximos.
   */
  confirmReview: async (item, { category, description }) => {
    const table = item.kind === 'card' ? 'card_purchases' : 'transactions'
    const desc = description?.trim() || item.description
    const { error } = await supabase
      .from(table)
      .update({ category, description: desc, needs_review: false })
      .eq('id', item.id)
    if (error) return { error }

    const pattern = normalizeMerchant(item.merchant)
    if (pattern) {
      // Solo se recuerda la descripción si el usuario la cambió.
      const label = desc !== item.description ? desc : null
      await supabase
        .from('merchant_rules')
        .upsert({ pattern, category, label }, { onConflict: 'user_id,pattern' })
      // Aplica lo mismo al resto de pendientes del mismo comercio.
      const updates = { category, needs_review: false, ...(label && { description: label }) }
      await Promise.all([
        supabase.from('transactions').update(updates)
          .eq('needs_review', true).eq('merchant', item.merchant).eq('type', item.type),
        item.type === 'expense' && supabase.from('card_purchases').update(updates)
          .eq('needs_review', true).eq('merchant', item.merchant),
      ])
    }
    await get().fetchFinance()
    return { error: null }
  },

  // ── Derivados ────────────────────────────────────────────────────────────
  getInstallments: () => {
    const { cards, cardPurchases } = get()
    const byId = Object.fromEntries(cards.map((c) => [c.id, c]))
    return cardPurchases.flatMap((p) => buildInstallments(p, byId[p.card_id]))
  },

  /** Gastos de tarjeta que ya impactaron (cuotas vencidas hasta hoy), en ARS. */
  getPaidInstallmentsARS: () =>
    get().getInstallments().filter((i) => isARS(i) && i.due_date <= today()),

  /**
   * Movimientos en ARS unificados (cuenta + cuotas de tarjeta ya vencidas),
   * opcionalmente filtrados por rango { from, to } (fechas 'YYYY-MM-DD', inclusive).
   */
  getMovementsARS: (range) => {
    const inRange = (d) => !range || ((!range.from || d >= range.from) && (!range.to || d <= range.to))
    const cash = get().transactions.filter(isARS).map((t) => ({
      id: t.id,
      date: t.date,
      type: t.type,
      amount: Number(t.amount),
      category: t.category,
      description: t.description || t.category,
      source: 'cuenta',
    }))
    const card = get().getPaidInstallmentsARS().map((i) => ({
      id: `${i.purchase_id}-${i.number}`,
      date: i.due_date,
      type: 'expense',
      amount: i.amount,
      category: i.category,
      description: i.of > 1 ? `${i.merchant} (cuota ${i.number}/${i.of})` : i.merchant,
      source: 'tarjeta',
    }))
    return [...cash, ...card].filter((m) => inRange(m.date)).sort((a, b) => b.date.localeCompare(a.date))
  },

  getTotals: (range) => {
    const movs = get().getMovementsARS(range)
    const sum = (type) => movs.filter((m) => m.type === type).reduce((s, m) => s + m.amount, 0)
    const income = sum('income')
    const expense = sum('expense')
    return { income, expense, balance: income - expense }
  },

  getMonthlyData: (range) => {
    const map = {}
    get().getMovementsARS(range).forEach((m) => {
      const month = m.date.slice(0, 7)
      if (!map[month]) map[month] = { month, income: 0, expense: 0 }
      map[month][m.type] += m.amount
    })
    return Object.values(map).sort((a, b) => a.month.localeCompare(b.month))
  },

  /** Gastos del rango agrupados por categoría, de mayor a menor. */
  getExpensesByCategory: (range) => {
    const map = {}
    get().getMovementsARS(range).filter((m) => m.type === 'expense').forEach((m) => {
      const key = m.category || 'Sin categoría'
      map[key] = (map[key] ?? 0) + m.amount
    })
    return Object.entries(map).map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount)
  },

  /** Lo que hay que pagar de tarjeta en cada uno de los próximos `months` meses. */
  getCardProjection: (months = 6) => {
    const now = new Date()
    const keys = Array.from({ length: months }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    })
    const rows = Object.fromEntries(keys.map((k) => [k, { month: k, ARS: 0, USD: 0, items: [] }]))
    get().getInstallments().forEach((i) => {
      const row = rows[i.due_date.slice(0, 7)]
      if (!row) return
      row[i.currency] = (row[i.currency] ?? 0) + i.amount
      row.items.push(i)
    })
    return keys.map((k) => rows[k])
  },
}))
