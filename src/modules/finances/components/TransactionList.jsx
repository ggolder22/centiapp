import { useState } from 'react'
import { Trash2, TrendingUp, TrendingDown, Pencil, Check, X, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { useFinanceStore, CATEGORIES } from '../../../store/financeStore'
import { fmtMoney, fmtMonth } from '../../../shared/lib/format'

const input =
  'bg-gray-700 rounded-lg px-2 py-1.5 text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500'

function EditRow({ t, onDone }) {
  const updateTransaction = useFinanceStore((s) => s.updateTransaction)
  const [form, setForm] = useState({
    description: t.description ?? '',
    category: t.category,
    date: t.date,
    amount: t.amount,
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (field, value) => setForm((f) => ({ ...f, [field]: value }))

  // Si la categoría actual no está en la lista (p. ej. vino de una regla vieja), la mantenemos como opción.
  const categories = CATEGORIES[t.type].includes(t.category)
    ? CATEGORIES[t.type]
    : [t.category, ...CATEGORIES[t.type]]

  const save = async () => {
    if (!form.date) { setError('Elegí una fecha'); return }
    if (!(Number(form.amount) > 0)) { setError('Monto inválido'); return }
    setSaving(true)
    const { error } = await updateTransaction(t.id, {
      description: form.description.trim() || null,
      category: form.category,
      date: form.date,
      amount: Number(form.amount),
      needs_review: false,
    })
    setSaving(false)
    if (error) { setError(error.message); return }
    onDone()
  }

  return (
    <li className="px-5 py-3 bg-gray-750 space-y-2">
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_10rem_9rem_8rem] gap-2">
        <input className={input} value={form.description} placeholder="Descripción"
          onChange={(e) => set('description', e.target.value)} />
        <select className={input} value={form.category} onChange={(e) => set('category', e.target.value)}>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <input className={input} type="date" value={form.date} onChange={(e) => set('date', e.target.value)} />
        <input className={input} type="number" min="0" step="0.01" value={form.amount}
          onChange={(e) => set('amount', e.target.value)} />
      </div>
      <div className="flex items-center justify-end gap-2">
        {error && <span className="text-xs text-rose-400 mr-auto">{error}</span>}
        <button onClick={onDone} className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-200 px-2 py-1">
          <X size={14} /> Cancelar
        </button>
        <button onClick={save} disabled={saving}
          className="flex items-center gap-1 text-xs bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg px-3 py-1.5">
          <Check size={14} /> {saving ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </li>
  )
}

const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const dayLabel = (date) => {
  const [y, m, d] = date.split('-').map(Number)
  return `${WEEKDAYS[new Date(y, m - 1, d).getDay()]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`
}
const shiftMonth = (month, delta) => {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
const thisMonth = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

const chip = (active) =>
  `px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
    active ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-400 hover:bg-gray-600'
  }`

/**
 * @param {{ month: string, onMonthChange: (m: string) => void }} props
 *   month = 'YYYY-MM' o 'all'
 */
export default function TransactionList({ month, onMonthChange }) {
  const transactions = useFinanceStore((s) => s.transactions)
  const deleteTransaction = useFinanceStore((s) => s.deleteTransaction)
  const [editingId, setEditingId] = useState(null)
  const [type, setType] = useState('all')
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState('')
  const [onlyReview, setOnlyReview] = useState(false)

  const q = query.trim().toLowerCase()
  const filtered = transactions.filter((t) =>
    (month === 'all' || t.date.startsWith(month)) &&
    (type === 'all' || t.type === type) &&
    (!category || t.category === category) &&
    (!onlyReview || t.needs_review) &&
    (!q || `${t.description ?? ''} ${t.merchant ?? ''} ${t.category}`.toLowerCase().includes(q)),
  )

  const sumARS = (tp) => filtered
    .filter((t) => t.type === tp && (t.currency ?? 'ARS') === 'ARS')
    .reduce((s, t) => s + Number(t.amount), 0)
  const income = sumARS('income')
  const expense = sumARS('expense')

  // Agrupado por día (la lista ya viene ordenada por fecha descendente).
  const groups = []
  for (const t of filtered) {
    const last = groups[groups.length - 1]
    if (last?.date === t.date) last.items.push(t)
    else groups.push({ date: t.date, items: [t] })
  }

  const categories = [...new Set(transactions.map((t) => t.category))].sort()
  const hasFilters = type !== 'all' || category || q || onlyReview
  const clearFilters = () => { setType('all'); setCategory(''); setQuery(''); setOnlyReview(false) }

  return (
    <div className="bg-gray-800 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-700 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-gray-100">Movimientos</h2>
          <div className="flex items-center gap-1">
            {month !== 'all' && (
              <>
                <button onClick={() => onMonthChange(shiftMonth(month, -1))} className="p-1 text-gray-400 hover:text-gray-100" title="Mes anterior">
                  <ChevronLeft size={18} />
                </button>
                <span className="text-sm text-gray-200 w-20 text-center">{fmtMonth(month)}</span>
                <button onClick={() => onMonthChange(shiftMonth(month, 1))} className="p-1 text-gray-400 hover:text-gray-100" title="Mes siguiente">
                  <ChevronRight size={18} />
                </button>
              </>
            )}
            <button
              onClick={() => onMonthChange(month === 'all' ? thisMonth() : 'all')}
              className="ml-1 text-xs text-indigo-400 hover:text-indigo-300"
            >
              {month === 'all' ? 'Ver por mes' : 'Ver todo'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button className={chip(type === 'all')} onClick={() => setType('all')}>Todos</button>
          <button className={chip(type === 'income')} onClick={() => setType('income')}>Ingresos</button>
          <button className={chip(type === 'expense')} onClick={() => setType('expense')}>Gastos</button>
          <button className={chip(onlyReview)} onClick={() => setOnlyReview((v) => !v)}>Sin revisar</button>
          <select className={`${input} text-xs py-1`} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Todas las categorías</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <div className="relative flex-1 min-w-[8rem]">
            <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-500" />
            <input className={`${input} w-full pl-7 text-xs py-1`} placeholder="Buscar…"
              value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-400">
          <span>{filtered.length} movimientos</span>
          <span className="text-emerald-400">+{fmtMoney(income, 'ARS', { maximumFractionDigits: 0 })}</span>
          <span className="text-rose-400">-{fmtMoney(expense, 'ARS', { maximumFractionDigits: 0 })}</span>
          {hasFilters && (
            <button onClick={clearFilters} className="ml-auto text-indigo-400 hover:text-indigo-300">Limpiar filtros</button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="p-8 text-center text-gray-500 text-sm">
          {transactions.length === 0 ? 'Sin transacciones. ¡Agregá la primera!' : 'No hay movimientos con estos filtros.'}
        </p>
      ) : groups.map((g) => (
      <div key={g.date}>
      <div className="px-5 py-1.5 bg-gray-900/40 text-xs text-gray-500 font-medium">{dayLabel(g.date)}</div>
      <ul className="divide-y divide-gray-700">
        {g.items.map((t) => (
          editingId === t.id ? (
            <EditRow key={t.id} t={t} onDone={() => setEditingId(null)} />
          ) : (
            <li key={t.id} className="flex items-center gap-3 px-5 py-3 hover:bg-gray-750 transition-colors">
              <div className={`p-1.5 rounded-lg ${t.type === 'income' ? 'bg-emerald-900' : 'bg-rose-900'}`}>
                {t.type === 'income'
                  ? <TrendingUp size={14} className="text-emerald-400" />
                  : <TrendingDown size={14} className="text-rose-400" />
                }
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-gray-100 truncate">{t.description || t.category}</p>
                <p className="text-xs text-gray-500">
                  {t.category}
                  {t.source === 'email' && <span className="ml-1.5 text-indigo-400">· email</span>}
                  {t.needs_review && <span className="ml-1.5 text-amber-400">· sin revisar</span>}
                </p>
              </div>
              <span className={`text-sm font-semibold ${t.type === 'income' ? 'text-emerald-400' : 'text-rose-400'}`}>
                {t.type === 'income' ? '+' : '-'}{fmtMoney(t.amount, t.currency ?? 'ARS')}
              </span>
              <button
                onClick={() => setEditingId(t.id)}
                className="text-gray-600 hover:text-indigo-400 transition-colors ml-1"
                title="Editar"
              >
                <Pencil size={14} />
              </button>
              <button
                onClick={() => deleteTransaction(t.id)}
                className="text-gray-600 hover:text-rose-400 transition-colors"
                title="Eliminar"
              >
                <Trash2 size={14} />
              </button>
            </li>
          )
        ))}
      </ul>
      </div>
      ))}
    </div>
  )
}
