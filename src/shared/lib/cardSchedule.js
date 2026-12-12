// Cálculo de cuotas de tarjeta de crédito.
// Una compra hecha hasta el día de cierre entra en el resumen de ese mes;
// si es posterior, en el del mes siguiente. Cada cuota se paga en el
// vencimiento de su resumen.

export const DEFAULT_CLOSING_DAY = 25
export const DEFAULT_DUE_DAY = 5

const pad = (n) => String(n).padStart(2, '0')

// Mes como índice absoluto (año * 12 + mes0) para sumar meses sin problemas.
const toMonthIndex = (y, m0) => y * 12 + m0

function monthIndexToDate(idx, day) {
  const y = Math.floor(idx / 12)
  const m0 = idx % 12
  const lastDay = new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate()
  return `${y}-${pad(m0 + 1)}-${pad(Math.min(day, lastDay))}`
}

export function firstDueMonthIndex(purchaseDate, closingDay, dueDay) {
  const [y, m, d] = purchaseDate.split('-').map(Number)
  const closingIdx = toMonthIndex(y, m - 1) + (d > closingDay ? 1 : 0)
  // Si el vencimiento es un día "anterior" al cierre, cae el mes siguiente al cierre.
  return closingIdx + (dueDay <= closingDay ? 1 : 0)
}

/** Lista de cuotas de una compra: [{ number, of, due_date, amount, ... }] */
export function buildInstallments(purchase, card) {
  const n = Math.max(1, Number(purchase.installments) || 1)
  const closingDay = card?.closing_day ?? DEFAULT_CLOSING_DAY
  const dueDay = card?.due_day ?? DEFAULT_DUE_DAY
  const first = firstDueMonthIndex(purchase.purchase_date, closingDay, dueDay)

  // Repartimos en centavos; la diferencia de redondeo va en la última cuota.
  const cents = Math.round(Number(purchase.amount) * 100)
  const base = Math.floor(cents / n)
  const remainder = cents - base * n

  return Array.from({ length: n }, (_, i) => ({
    purchase_id: purchase.id,
    card_id: purchase.card_id,
    merchant: purchase.merchant,
    category: purchase.category,
    needs_review: !!purchase.needs_review,
    currency: purchase.currency ?? 'ARS',
    number: i + 1,
    of: n,
    due_date: monthIndexToDate(first + i, dueDay),
    amount: (base + (i === n - 1 ? remainder : 0)) / 100,
  }))
}
