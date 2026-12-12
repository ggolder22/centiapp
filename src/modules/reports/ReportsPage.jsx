import { useEffect, useState } from 'react'
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Legend,
} from 'recharts'
import { ChevronLeft, ChevronRight, FileDown, Sheet, AlertTriangle, Info, ArrowUpRight, ArrowDownRight } from 'lucide-react'
import { useFinanceStore } from '../../store/financeStore'
import { fmtMoney, fmtMonth } from '../../shared/lib/format'
import { buildMonthlyReport, currentMonth, shiftMonth, movementsToCSV, downloadFile } from './monthlyReport'

const ars = (n) => fmtMoney(n, 'ARS', { maximumFractionDigits: 0 })
const usd = (n) => fmtMoney(n, 'USD', { maximumFractionDigits: 2 })
const compact = (n) =>
  new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
const pct = (r) => `${Math.round(r * 100)}%`

const PALETTE = ['#4f46e5', '#0891b2', '#059669', '#d97706', '#db2777', '#7c3aed', '#65a30d', '#dc2626', '#0d9488', '#9ca3af']
const INCOME = '#059669'
const EXPENSE = '#e11d48'
const BALANCE = '#4f46e5'

function Section({ title, children, className = '' }) {
  return (
    <section className={`break-inside-avoid ${className}`}>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 mb-3">{title}</h2>
      {children}
    </section>
  )
}

function Kpi({ label, value, change, invert, sub }) {
  // invert: para gastos, subir es malo.
  const good = change == null ? null : invert ? change <= 0 : change >= 0
  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-2xl font-bold text-slate-900 mt-1">{value}</p>
      {change != null && (
        <p className={`text-xs mt-1 flex items-center gap-0.5 ${good ? 'text-emerald-600' : 'text-rose-600'}`}>
          {change >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
          {change >= 0 ? '+' : ''}{pct(change)} vs mes anterior
        </p>
      )}
      {sub && <p className="text-xs text-slate-500 mt-1">{sub}</p>}
    </div>
  )
}

export default function ReportsPage() {
  const fetchFinance = useFinanceStore((s) => s.fetchFinance)
  const transactions = useFinanceStore((s) => s.transactions)
  useFinanceStore((s) => s.cardPurchases)
  useFinanceStore((s) => s.cards)
  const getInstallments = useFinanceStore((s) => s.getInstallments)
  const [month, setMonth] = useState(currentMonth)

  useEffect(() => { fetchFinance() }, [fetchFinance])

  const r = buildMonthlyReport(month, { transactions, installments: getInstallments() })
  const { totals: t } = r
  const totalCat = r.byCategory.reduce((s, c) => s + c.amount, 0)
  const topCats = r.byCategory.length > 8
    ? [...r.byCategory.slice(0, 7), { name: 'Otras', amount: r.byCategory.slice(7).reduce((s, c) => s + c.amount, 0) }]
    : r.byCategory
  const maxMerchant = r.topMerchants[0]?.amount ?? 1
  const generated = new Date().toLocaleDateString('es-AR')

  const exportPDF = () => {
    const prevTitle = document.title
    document.title = `CentiApp - Resumen ${fmtMonth(month)}`
    window.print()
    document.title = prevTitle
  }
  const exportExcel = () =>
    downloadFile(movementsToCSV(r.movements), `centiapp-movimientos-${month}.csv`, 'text/csv;charset=utf-8')

  return (
    <div className="max-w-4xl mx-auto space-y-4 print:max-w-none">
      {/* Barra de controles (no se imprime) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Informes</h1>
          <p className="text-sm text-gray-400 mt-1">Resumen ejecutivo mensual</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-gray-800 rounded-lg">
            <button onClick={() => setMonth(shiftMonth(month, -1))} className="p-2 text-gray-400 hover:text-gray-100" title="Mes anterior">
              <ChevronLeft size={18} />
            </button>
            <input
              type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)}
              className="bg-transparent text-sm text-gray-100 w-36 text-center focus:outline-none [color-scheme:dark]"
            />
            <button onClick={() => setMonth(shiftMonth(month, 1))} className="p-2 text-gray-400 hover:text-gray-100" title="Mes siguiente">
              <ChevronRight size={18} />
            </button>
          </div>
          <button onClick={exportPDF} className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm rounded-lg px-3 py-2">
            <FileDown size={16} /> PDF
          </button>
          <button onClick={exportExcel} className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm rounded-lg px-3 py-2">
            <Sheet size={16} /> Excel
          </button>
        </div>
      </div>

      {/* Hoja del informe */}
      <article className="bg-white text-slate-800 rounded-2xl shadow-xl p-6 sm:p-10 space-y-8 print:shadow-none print:rounded-none print:p-0">
        <header className="flex items-end justify-between border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs font-semibold text-indigo-600 tracking-wide uppercase">CentiApp · Resumen mensual</p>
            <h1 className="text-3xl font-bold text-slate-900 mt-1 capitalize">{fmtMonth(month)}</h1>
          </div>
          <p className="text-xs text-slate-400">Generado el {generated}</p>
        </header>

        {/* 1. Números principales */}
        <Section title="Números principales">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Kpi label="Ingresos" value={ars(t.income)} change={r.changes.income} />
            <Kpi label="Gastos" value={ars(t.expense)} change={r.changes.expense} invert />
            <Kpi label="Balance" value={ars(t.balance)} sub={`Mes anterior: ${ars(r.prev.balance)}`} />
            <Kpi
              label="Ahorro"
              value={t.savingsRate == null ? '—' : pct(t.savingsRate)}
              sub={t.savingsRate == null ? 'Sin ingresos en el mes' : 'del ingreso'}
            />
          </div>
          <p className="text-[11px] text-slate-400 mt-2">
            En pesos. Incluye movimientos de cuenta y las cuotas de tarjeta que vencen en el mes. Los dólares se informan aparte.
          </p>
        </Section>

        {/* 7. Alertas (arriba: es lo primero que conviene mirar) */}
        {r.alerts.length > 0 && (
          <Section title="Para revisar">
            <ul className="space-y-1.5">
              {r.alerts.map((a, i) => (
                <li key={i} className={`flex items-start gap-2 text-sm rounded-lg px-3 py-2 ${a.level === 'warn' ? 'bg-amber-50 text-amber-900' : 'bg-slate-50 text-slate-700'}`}>
                  {a.level === 'warn' ? <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-500" /> : <Info size={16} className="mt-0.5 shrink-0 text-slate-400" />}
                  <span className="flex-1">
                    {a.text}
                    {a.date && <span className="text-slate-400"> · {a.date.slice(8, 10)}/{a.date.slice(5, 7)}</span>}
                  </span>
                  {a.amount != null && <span className="font-medium">{a.sign ?? ''}{ars(a.amount)}</span>}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* 2. Gastos por categoría */}
        <Section title="Gastos por categoría">
          {topCats.length === 0 ? (
            <p className="text-sm text-slate-400">Sin gastos en el mes.</p>
          ) : (
            <div className="grid md:grid-cols-[220px_1fr] gap-6 items-center print:grid-cols-[200px_1fr]">
              <div className="h-[220px] print:h-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={topCats} dataKey="amount" nameKey="name" innerRadius="55%" outerRadius="95%" paddingAngle={1} isAnimationActive={false}>
                      {topCats.map((c, i) => <Cell key={c.name} fill={PALETTE[i % PALETTE.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v) => ars(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-2">
                {topCats.map((c, i) => (
                  <li key={c.name} className="flex items-center gap-2 text-sm">
                    <span className="w-3 h-3 rounded-sm shrink-0" style={{ background: PALETTE[i % PALETTE.length] }} />
                    <span className="flex-1 text-slate-700">{c.name}</span>
                    <span className="text-slate-400 w-12 text-right">{pct(c.amount / totalCat)}</span>
                    <span className="font-medium text-slate-900 w-32 text-right">{ars(c.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>

        {/* 3. Evolución */}
        <Section title="Evolución últimos 6 meses">
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={r.evolution} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tickFormatter={fmtMonth} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={compact} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} width={48} />
                <Tooltip formatter={(v) => ars(v)} labelFormatter={fmtMonth} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="income" name="Ingresos" fill={INCOME} radius={[3, 3, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="expense" name="Gastos" fill={EXPENSE} radius={[3, 3, 0, 0]} isAnimationActive={false} />
                <Line dataKey="balance" name="Balance" stroke={BALANCE} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Section>

        <div className="grid md:grid-cols-2 gap-8 print:grid-cols-2">
          {/* 4. Top comercios */}
          <Section title="Dónde más gastaste">
            {r.topMerchants.length === 0 ? (
              <p className="text-sm text-slate-400">Sin gastos en el mes.</p>
            ) : (
              <ol className="space-y-2">
                {r.topMerchants.map((m, i) => (
                  <li key={m.name} className="text-sm">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-700 truncate"><span className="text-slate-400 mr-1.5">{i + 1}.</span>{m.name}</span>
                      <span className="font-medium text-slate-900 shrink-0">{ars(m.amount)}</span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full mt-1">
                      <div className="h-full bg-rose-400 rounded-full" style={{ width: `${(m.amount / maxMerchant) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Section>

          <div className="space-y-8">
            {/* 5. Tarjeta */}
            <Section title="Tarjeta de crédito">
              <div className="grid grid-cols-2 gap-3 mb-3">
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-xs text-slate-500">Vence este mes</p>
                  <p className="text-lg font-bold text-slate-900">{ars(r.card.thisMonthARS)}</p>
                  {r.card.thisMonthUSD > 0 && <p className="text-xs text-slate-500">+ {usd(r.card.thisMonthUSD)}</p>}
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-xs text-slate-500">Comprometido próximos 6 meses</p>
                  <p className="text-lg font-bold text-slate-900">{ars(r.card.committedARS)}</p>
                </div>
              </div>
              <ul className="text-sm divide-y divide-slate-100">
                {r.card.upcoming.filter((u) => u.ARS > 0 || u.USD > 0).map((u) => (
                  <li key={u.month} className="flex justify-between py-1.5">
                    <span className="text-slate-600 capitalize">{fmtMonth(u.month)}</span>
                    <span className="text-slate-900">
                      {ars(u.ARS)}{u.USD > 0 && <span className="text-slate-500"> + {usd(u.USD)}</span>}
                    </span>
                  </li>
                ))}
                {r.card.upcoming.every((u) => !u.ARS && !u.USD) && (
                  <li className="py-1.5 text-slate-400">Sin cuotas futuras.</li>
                )}
              </ul>
            </Section>

            {/* 6. Dólares */}
            <Section title="Gastos en dólares">
              {r.usd.items.length === 0 ? (
                <p className="text-sm text-slate-400">Sin gastos en dólares.</p>
              ) : (
                <>
                  <ul className="text-sm divide-y divide-slate-100">
                    {r.usd.items.map((m) => (
                      <li key={m.id} className="flex justify-between gap-2 py-1.5">
                        <span className="text-slate-600 truncate">{m.description}</span>
                        <span className="text-slate-900 shrink-0">{usd(m.amount)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="flex justify-between text-sm font-semibold text-slate-900 border-t border-slate-200 pt-2 mt-1">
                    <span>Total</span><span>{usd(r.usd.total)}</span>
                  </p>
                </>
              )}
            </Section>
          </div>
        </div>

        <footer className="text-[11px] text-slate-400 border-t border-slate-200 pt-3">
          {r.movements.length} movimientos en el mes. El detalle completo está en la descarga de Excel.
        </footer>
      </article>
    </div>
  )
}
