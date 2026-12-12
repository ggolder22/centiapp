// Cálculos del resumen mensual. Funciones puras: reciben los datos del store.
//
// Criterio: un mes incluye los movimientos de cuenta con fecha en el mes y las
// cuotas de tarjeta que VENCEN en el mes (es lo que efectivamente se paga).
// Los totales principales son en pesos; los dólares se informan aparte.

const pad = (n) => String(n).padStart(2, '0')

export const shiftMonth = (month, delta) => {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

export const currentMonth = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

const cur = (row) => row.currency ?? 'ARS'

/** Movimientos de un mes (cuenta + cuotas de tarjeta), en todas las monedas. */
export function monthMovements(month, { transactions, installments }) {
  const cash = transactions
    .filter((t) => t.date.startsWith(month))
    .map((t) => ({
      id: t.id,
      date: t.date,
      type: t.type,
      amount: Number(t.amount),
      currency: cur(t),
      category: t.category || 'Sin categoría',
      merchant: t.merchant || t.description || t.category,
      description: t.description || t.merchant || t.category,
      source: 'Cuenta',
      needsReview: !!t.needs_review,
    }))
  const card = installments
    .filter((i) => i.due_date.startsWith(month))
    .map((i) => ({
      id: `${i.purchase_id}-${i.number}`,
      date: i.due_date,
      type: 'expense',
      amount: i.amount,
      currency: cur(i),
      category: i.category || 'Sin categoría',
      merchant: i.merchant,
      description: i.of > 1 ? `${i.merchant} (cuota ${i.number}/${i.of})` : i.merchant,
      source: 'Tarjeta',
      needsReview: !!i.needs_review,
    }))
  return [...cash, ...card].sort((a, b) => a.date.localeCompare(b.date))
}

function totals(movs) {
  const ars = movs.filter((m) => m.currency === 'ARS')
  const sum = (type) => ars.filter((m) => m.type === type).reduce((s, m) => s + m.amount, 0)
  const income = sum('income')
  const expense = sum('expense')
  return { income, expense, balance: income - expense, savingsRate: income > 0 ? (income - expense) / income : null }
}

function groupSum(items, key) {
  const map = {}
  items.forEach((m) => { map[key(m)] = (map[key(m)] ?? 0) + m.amount })
  return Object.entries(map).map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount)
}

const pctChange = (now, before) => (before > 0 ? (now - before) / before : null)

export function buildMonthlyReport(month, data) {
  const movs = monthMovements(month, data)
  const prevMovs = monthMovements(shiftMonth(month, -1), data)
  const t = totals(movs)
  const prev = totals(prevMovs)

  const arsExpenses = movs.filter((m) => m.type === 'expense' && m.currency === 'ARS')
  const byCategory = groupSum(arsExpenses, (m) => m.category)
  const prevByCategory = Object.fromEntries(
    groupSum(prevMovs.filter((m) => m.type === 'expense' && m.currency === 'ARS'), (m) => m.category)
      .map((c) => [c.name, c.amount]),
  )

  const evolution = Array.from({ length: 6 }, (_, i) => {
    const m = shiftMonth(month, i - 5)
    const tt = totals(monthMovements(m, data))
    return { month: m, income: tt.income, expense: tt.expense, balance: tt.balance }
  })

  const topMerchants = groupSum(arsExpenses, (m) => m.merchant).slice(0, 10)

  // Tarjeta: lo que vence este mes y lo comprometido en los próximos 6.
  const cardThisMonth = movs.filter((m) => m.source === 'Tarjeta')
  const cardSum = (items, c) => items.filter((m) => m.currency === c).reduce((s, m) => s + m.amount, 0)
  const upcoming = Array.from({ length: 6 }, (_, i) => {
    const m = shiftMonth(month, i + 1)
    const items = data.installments.filter((x) => x.due_date.startsWith(m))
    return { month: m, ARS: cardSum(items, 'ARS'), USD: cardSum(items, 'USD') }
  })

  const usd = movs.filter((m) => m.currency === 'USD' && m.type === 'expense')

  // Alertas
  const alerts = []
  const pending = movs.filter((m) => m.needsReview).length
  if (pending) alerts.push({ level: 'warn', text: `${pending} movimiento${pending > 1 ? 's' : ''} sin revisar (categoría a confirmar).` })
  const bigThreshold = t.expense * 0.08
  arsExpenses
    .filter((m) => m.amount >= bigThreshold && m.amount >= 100000)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)
    .forEach((m) => alerts.push({ level: 'info', text: `Gasto grande: ${m.description}`, amount: m.amount, date: m.date }))
  byCategory.forEach((c) => {
    const before = prevByCategory[c.name] ?? 0
    const change = pctChange(c.amount, before)
    if (before > 0 && change >= 0.3 && c.amount - before >= 50000) {
      alerts.push({ level: 'warn', text: `${c.name} subió ${Math.round(change * 100)}% respecto del mes anterior.`, amount: c.amount - before, sign: '+' })
    }
  })
  if (t.income === 0 && t.expense > 0) alerts.push({ level: 'warn', text: 'No hay ingresos cargados en este mes.' })

  return {
    month,
    totals: t,
    prev,
    changes: {
      income: pctChange(t.income, prev.income),
      expense: pctChange(t.expense, prev.expense),
    },
    byCategory,
    evolution,
    topMerchants,
    card: {
      thisMonthARS: cardSum(cardThisMonth, 'ARS'),
      thisMonthUSD: cardSum(cardThisMonth, 'USD'),
      count: cardThisMonth.length,
      upcoming,
      committedARS: upcoming.reduce((s, u) => s + u.ARS, 0),
    },
    usd: { items: usd, total: usd.reduce((s, m) => s + m.amount, 0) },
    alerts,
    movements: movs,
  }
}

/** CSV para Excel (configuración regional AR: separador ';' y coma decimal). */
export function movementsToCSV(movs) {
  const esc = (v) => {
    const s = String(v ?? '')
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const num = (n) => n.toFixed(2).replace('.', ',')
  const header = ['Fecha', 'Tipo', 'Origen', 'Categoría', 'Descripción', 'Moneda', 'Monto', 'Sin revisar']
  const rows = movs.map((m) => [
    m.date.split('-').reverse().join('/'),
    m.type === 'income' ? 'Ingreso' : 'Gasto',
    m.source,
    m.category,
    m.description,
    m.currency,
    num(m.type === 'income' ? m.amount : -m.amount),
    m.needsReview ? 'Sí' : '',
  ])
  return '﻿' + [header, ...rows].map((r) => r.map(esc).join(';')).join('\r\n')
}

export function downloadFile(content, filename, type) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
