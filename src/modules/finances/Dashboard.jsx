import { useEffect, useState } from 'react'
import { useFinanceStore } from '../../store/financeStore'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import SummaryCards from './components/SummaryCards'
import { fmtMoney, fmtMonth } from '../../shared/lib/format'

const fmt = (n) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n)

const pad = (n) => String(n).padStart(2, '0')
const ym = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
const lastDayOf = (month) => {
  const [y, m] = month.split('-').map(Number)
  return `${month}-${pad(new Date(y, m, 0).getDate())}`
}
const monthRange = (month) => ({ from: `${month}-01`, to: lastDayOf(month) })

const PERIODS = [
  { id: 'month', label: 'Mes en curso' },
  { id: 'prev', label: 'Mes anterior' },
  { id: 'pick', label: 'Elegir mes' },
  { id: '3m', label: 'Últimos 3 meses' },
  { id: 'year', label: 'Año en curso' },
  { id: 'all', label: 'Acumulado' },
]

/** Devuelve { range, label } para el período elegido. range undefined = todo. */
function resolvePeriod(period, pickedMonth) {
  const now = new Date()
  const current = ym(now)
  switch (period) {
    case 'month':
      return { range: monthRange(current), label: fmtMonth(current) }
    case 'prev': {
      const prev = ym(new Date(now.getFullYear(), now.getMonth() - 1, 1))
      return { range: monthRange(prev), label: fmtMonth(prev) }
    }
    case 'pick':
      return { range: monthRange(pickedMonth), label: fmtMonth(pickedMonth) }
    case '3m': {
      const start = ym(new Date(now.getFullYear(), now.getMonth() - 2, 1))
      return { range: { from: `${start}-01`, to: lastDayOf(current) }, label: `${fmtMonth(start)} – ${fmtMonth(current)}` }
    }
    case 'year':
      return { range: { from: `${now.getFullYear()}-01-01`, to: `${now.getFullYear()}-12-31` }, label: `Año ${now.getFullYear()}` }
    default:
      return { range: undefined, label: 'Todo el historial' }
  }
}

export default function Dashboard() {
  const fetchFinance = useFinanceStore((s) => s.fetchFinance)
  const getMonthlyData = useFinanceStore((s) => s.getMonthlyData)
  const getMovementsARS = useFinanceStore((s) => s.getMovementsARS)
  const getExpensesByCategory = useFinanceStore((s) => s.getExpensesByCategory)
  useFinanceStore((s) => s.transactions)
  useFinanceStore((s) => s.cardPurchases) // re-render cuando cambian las cuotas
  useFinanceStore((s) => s.cards)

  const [period, setPeriod] = useState('month')
  const [pickedMonth, setPickedMonth] = useState(() => ym(new Date()))
  const { range, label } = resolvePeriod(period, pickedMonth)

  // El gráfico muestra siempre varios meses para comparar: el período elegido
  // o, si es un solo mes, los 6 meses que terminan en él.
  const isSingleMonth = ['month', 'prev', 'pick'].includes(period)
  const chartRange = isSingleMonth
    ? (() => {
        const [y, m] = range.from.split('-').map(Number)
        return { from: `${ym(new Date(y, m - 6, 1))}-01`, to: range.to }
      })()
    : range
  const data = getMonthlyData(chartRange)
  const movements = getMovementsARS(range)
  const byCategory = getExpensesByCategory(range)
  const totalExpense = byCategory.reduce((s, c) => s + c.amount, 0)

  useEffect(() => { fetchFinance() }, [fetchFinance])

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Dashboard</h1>
          <p className="text-sm text-gray-400 mt-1">
            Resumen de <span className="text-gray-200 font-medium">{label}</span>
          </p>
        </div>
        <div className="flex gap-2">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="bg-gray-800 border border-gray-700 text-gray-100 text-sm rounded-lg px-3 py-2"
          >
            {PERIODS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          {period === 'pick' && (
            <input
              type="month"
              value={pickedMonth}
              onChange={(e) => e.target.value && setPickedMonth(e.target.value)}
              className="bg-gray-800 border border-gray-700 text-gray-100 text-sm rounded-lg px-3 py-2"
            />
          )}
        </div>
      </div>

      <SummaryCards range={range} />
      <p className="text-xs text-gray-500 -mt-3">
        Solo pesos. Los gastos con tarjeta de crédito se cuentan en el mes en que vence cada cuota.
      </p>

      <div className="bg-gray-800 rounded-xl p-5">
        <h2 className="text-base font-semibold text-gray-100 mb-4">Gastos por categoría</h2>
        {byCategory.length === 0 ? (
          <p className="text-gray-500 text-sm">Sin gastos en este período.</p>
        ) : (
          <ul className="space-y-3">
            {byCategory.map((c) => {
              const pct = totalExpense ? (c.amount / totalExpense) * 100 : 0
              return (
                <li key={c.category}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-gray-300">{c.category}</span>
                    <span className="text-gray-400">
                      {fmt(c.amount)} <span className="text-gray-500">· {pct.toFixed(0)}%</span>
                    </span>
                  </div>
                  <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                    <div className="h-full bg-rose-500 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="bg-gray-800 rounded-xl p-5">
        <h2 className="text-base font-semibold text-gray-100 mb-4">Ingresos vs Gastos por mes</h2>
        {data.length === 0 ? (
          <p className="text-gray-500 text-sm text-center py-8">Sin datos en este período.</p>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={data} barGap={4}>
              <XAxis dataKey="month" tickFormatter={fmtMonth} tick={{ fill: '#9ca3af', fontSize: 12 }} />
              <YAxis tickFormatter={(v) => fmt(v)} tick={{ fill: '#9ca3af', fontSize: 11 }} width={80} />
              <Tooltip
                formatter={(value) => fmt(value)}
                labelFormatter={fmtMonth}
                contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: 8 }}
                labelStyle={{ color: '#e5e7eb' }}
              />
              <Legend wrapperStyle={{ color: '#9ca3af', fontSize: 12 }} />
              <Bar dataKey="income" name="Ingresos" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="expense" name="Gastos" fill="#f43f5e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="bg-gray-800 rounded-xl p-5">
        <h2 className="text-base font-semibold text-gray-100 mb-3">Últimos movimientos del período</h2>
        {movements.length === 0 ? (
          <p className="text-gray-500 text-sm">Sin movimientos en este período.</p>
        ) : (
          <ul className="space-y-2">
            {movements.slice(0, 8).map((m) => (
              <li key={m.id} className="flex justify-between items-center gap-3 text-sm">
                <span className="text-gray-300 min-w-0 truncate">
                  <span className="text-gray-500 mr-2">{m.date.slice(8, 10)}/{m.date.slice(5, 7)}</span>
                  {m.description}
                  <span className="text-gray-500"> · {m.category}{m.source === 'tarjeta' ? ' · tarjeta' : ''}</span>
                </span>
                <span className={`shrink-0 font-medium ${m.type === 'income' ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {m.type === 'income' ? '+' : '-'}{fmtMoney(m.amount, 'ARS', { maximumFractionDigits: 0 })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
