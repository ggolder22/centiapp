// Guarda un aviso de Santander ya parseado en la base.
// Lo usan tanto la app (cliente con sesión del usuario) como el endpoint
// /api/ingest-email (cliente con service role), por eso recibe el cliente `db`.
import { parseSantanderEmail, normalizeMerchant } from './santanderParser.js'

const FALLBACK_CATEGORY = { expense: 'Otro gasto', income: 'Otro ingreso' }

function matchRule(rules, merchant) {
  const name = normalizeMerchant(merchant)
  if (!name) return null
  // La regla más específica (patrón más largo) gana.
  return rules
    .filter((r) => name.includes(r.pattern))
    .sort((a, b) => b.pattern.length - a.pattern.length)[0] ?? null
}

async function findOrCreateCard(db, userId, card) {
  const { data: existing, error } = await db
    .from('credit_cards')
    .select('*')
    .eq('user_id', userId)
    .eq('last4', card.last4)
    .maybeSingle()
  if (error) throw error
  if (existing) return existing

  const { data, error: insertError } = await db
    .from('credit_cards')
    .insert({ user_id: userId, name: `Santander ${card.label}`, last4: card.last4 })
    .select()
    .single()
  if (insertError) throw insertError
  return data
}

/**
 * @returns {{ status: 'created'|'duplicate', table: string, row?: object }}
 */
export async function ingestParsed(db, userId, parsed, { fallbackDate } = {}) {
  const { data: rules, error: rulesError } = await db
    .from('merchant_rules')
    .select('pattern, category, label')
    .eq('user_id', userId)
  if (rulesError) throw rulesError

  const rule = matchRule(rules ?? [], parsed.merchant)
  const date = parsed.date ?? fallbackDate ?? new Date().toISOString().slice(0, 10)
  const common = {
    user_id: userId,
    amount: parsed.amount,
    currency: parsed.currency,
    category: rule?.category ?? FALLBACK_CATEGORY[parsed.direction],
    source: 'email',
    source_ref: parsed.sourceRef,
    needs_review: !rule,
  }

  let table, row
  if (parsed.card?.isCredit) {
    const card = await findOrCreateCard(db, userId, parsed.card)
    table = 'card_purchases'
    row = {
      ...common,
      card_id: card.id,
      merchant: parsed.merchant,
      description: rule?.label
        ?? (parsed.kind === 'auto_debit' ? `Débito automático ${parsed.merchant}` : parsed.merchant),
      installments: parsed.installments,
      purchase_date: date,
    }
  } else {
    table = 'transactions'
    row = {
      ...common,
      type: parsed.direction,
      merchant: parsed.merchant,
      description: rule?.label ?? parsed.description,
      date,
    }
  }

  const { data, error } = await db
    .from(table)
    .upsert(row, { onConflict: 'user_id,source_ref', ignoreDuplicates: true })
    .select()
  if (error) throw error
  return data?.length ? { status: 'created', table, row: data[0] } : { status: 'duplicate', table }
}

/**
 * Solo verifica (no escribe): ¿este email está cargado en la base?
 * @returns {{ status: 'loaded'|'missing'|'ignored', parsed?: object }}
 */
export async function checkEmail(db, userId, { subject = '', body = '', html = '' } = {}) {
  const parsed = parseSantanderEmail(body, subject) ?? parseSantanderEmail(html, subject)
  if (!parsed) return { status: 'ignored' }
  if (!parsed.sourceRef) return { status: 'missing', parsed }

  const table = parsed.card?.isCredit ? 'card_purchases' : 'transactions'
  const { data, error } = await db
    .from(table)
    .select('id')
    .eq('user_id', userId)
    .eq('source_ref', parsed.sourceRef)
    .limit(1)
  if (error) throw error
  return { status: data.length ? 'loaded' : 'missing', table, parsed }
}

/**
 * Parsea e ingesta un email. `body` puede ser texto plano; `html` se usa como respaldo.
 * @returns {{ status: 'created'|'duplicate'|'ignored', table?: string, parsed?: object }}
 */
export async function ingestEmail(db, userId, { subject = '', body = '', html = '', date } = {}) {
  const parsed = parseSantanderEmail(body, subject) ?? parseSantanderEmail(html, subject)
  if (!parsed) return { status: 'ignored' }
  const result = await ingestParsed(db, userId, parsed, { fallbackDate: date })
  return { ...result, parsed }
}
