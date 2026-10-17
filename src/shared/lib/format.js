export const fmtMoney = (n, currency = 'ARS', opts = {}) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency, ...opts }).format(n)

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

// "2026-11" → "nov 2026"
export const fmtMonth = (ym) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`
