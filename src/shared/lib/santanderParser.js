// Parser de los emails de aviso de Santander Argentina.
// Funciona tanto con el texto plano (Gmail getPlainBody / copiar-pegar) como con el HTML.
//
// Tipos reconocidos:
//   purchase    → "Pagaste $X" (consumo con tarjeta)
//   auto_debit  → "Aviso de débito automático"
//   transfer    → "Aviso de transferencia"

const ENTITIES = {
  nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', Uuml: 'Ü',
}

export function htmlToText(html) {
  return html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|td|th|li|h\d|table)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name] ?? m)
}

// Los reenvíos de Outlook agregan los links como "texto [https://...]" o "<https://...>".
const normalize = (text) =>
  text
    .replace(/\[(?:https?|mailto):[^\]]*\]/gi, ' ')
    .replace(/<(?:https?|mailto):[^>]*>/gi, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre']

// Fecha del email original en un reenvío: "Enviado: viernes, 16 de octubre de 2026 11:40"
function forwardedDate(text) {
  const m = text.match(/(?:Enviado|Fecha|Sent|Date)\s*:\s*(?:\p{L}+,?\s+)?(\d{1,2})\s+de\s+(\p{L}+)\s+de\s+(\d{4})/iu)
  const month = m && MONTHS_ES.indexOf(m[2].toLowerCase()) + 1
  if (!month) return null
  return `${m[3]}-${String(month).padStart(2, '0')}-${m[1].padStart(2, '0')}`
}

// "85.781,00" → 85781 · "29,00" → 29
export function parseAmount(str) {
  return Number(str.replace(/\./g, '').replace(',', '.'))
}

const CURRENCY = String.raw`(U\$S|U\$D|US\$|USD|\$)`
const NUMBER = String.raw`(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:,\d{1,2})?)`

const pick = (text, re) => text.match(re)?.[1]?.trim() ?? null

function money(text, label) {
  const m = text.match(new RegExp(`${label}\\s*:?\\s*${CURRENCY}\\s*${NUMBER}`, 'i'))
  if (!m) return null
  return { currency: m[1] === '$' ? 'ARS' : 'USD', amount: parseAmount(m[2]) }
}

function isoDate(ddmmyyyy) {
  if (!ddmmyyyy) return null
  const [d, m, y] = ddmmyyyy.split('/')
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
}

export function normalizeMerchant(name) {
  return (name ?? '').toUpperCase().replace(/\s+/g, ' ').trim()
}

/**
 * Devuelve el movimiento parseado o null si el email no es un aviso reconocido.
 * @param {string} raw   cuerpo del email (texto o HTML)
 * @param {string} [subject]
 */
export function parseSantanderEmail(raw, subject = '') {
  if (!raw) return null
  const text = normalize(/<\w+[^>]*>/.test(raw) ? htmlToText(raw) : raw)
  const lower = `${subject} ${text}`.toLowerCase()

  // "¿Intentaste hacer este pago?" es una alerta de seguridad, no un pago:
  // si se concreta, llega después el aviso "Pagaste $X".
  if (/intentaste hacer este pago/.test(lower)) return null

  const cardMatch = text.match(/Tarjeta\s+Santander\s+(.+?)\s+terminada\s+en\s+(\d{4})/i)
  const card = cardMatch
    ? { label: cardMatch[1].trim(), last4: cardMatch[2], isCredit: /cr[ée]dito/i.test(cardMatch[1]) }
    : null

  // ── Transferencia ────────────────────────────────────────────────────────
  const importe = money(text, 'Importe')
  if (lower.includes('transferencia') && importe) {
    const recipient = pick(text, /Destinatario\s*:?\s*(.+?)\s+Cuenta de origen/i)
    const reference = pick(text, /N[úu]mero de comprobante\s*:?\s*(\d+)/i)
    const incoming = /recibiste|te transfirieron|acreditamos/.test(lower)
    return {
      kind: 'transfer',
      direction: incoming ? 'income' : 'expense',
      ...importe,
      installments: 1,
      merchant: recipient,
      description: incoming ? 'Transferencia recibida' : `Transferencia a ${recipient ?? 'tercero'}`,
      date: isoDate(pick(text, /Fecha\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i)) ?? forwardedDate(text),
      time: null,
      card: null,
      account: pick(text, /Cuenta de origen\s*:?\s*(.+?)\s+CBU/i),
      cbu: pick(text, /CBU de Destino\s*:?\s*(\d+)/i),
      reference,
      sourceRef: reference ? `santander:transfer:${reference}` : null,
    }
  }

  // ── Consumo con tarjeta / débito automático ─────────────────────────────
  const monto = money(text, 'Monto')
  const merchant = pick(text, /Comercio\s*:?\s*(.+?)\s+(?:Fecha|Hora|Cuotas|Monto)\b/i)
  if (!monto || !merchant) return null

  const kind = /d[ée]bito autom[áa]tico/.test(lower) ? 'auto_debit' : 'purchase'
  const date = isoDate(pick(text, /Fecha\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i))
  const time = pick(text, /Hora\s*:?\s*(\d{1,2}:\d{2})/i)
  const installments = Number(pick(text, /Cuotas\s*:?\s*(\d+)/i) ?? 1) || 1

  return {
    kind,
    direction: 'expense',
    ...monto,
    installments,
    merchant: normalizeMerchant(merchant),
    description: normalizeMerchant(merchant),
    date,
    time,
    card,
    reference: null,
    sourceRef: ['santander', kind, card?.last4 ?? 'cta', date, time, monto.currency, monto.amount].join(':'),
  }
}
