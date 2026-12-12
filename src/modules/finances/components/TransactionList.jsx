import { useState } from 'react'
import { Trash2, TrendingUp, TrendingDown, Pencil, Check, X } from 'lucide-react'
import { useFinanceStore, CATEGORIES } from '../../../store/financeStore'
import { fmtMoney } from '../../../shared/lib/format'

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

export default function TransactionList() {
  const transactions = useFinanceStore((s) => s.transactions)
  const deleteTransaction = useFinanceStore((s) => s.deleteTransaction)
  const [editingId, setEditingId] = useState(null)

  if (transactions.length === 0) {
    return (
      <div className="bg-gray-800 rounded-xl p-8 text-center text-gray-500 text-sm">
        Sin transacciones. ¡Agregá la primera!
      </div>
    )
  }

  return (
    <div className="bg-gray-800 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-700">
        <h2 className="text-base font-semibold text-gray-100">Últimas transacciones</h2>
      </div>
      <ul className="divide-y divide-gray-700">
        {transactions.map((t) => (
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
                  {t.category} · {t.date}
                  {t.source === 'email' && <span className="ml-1.5 text-indigo-400">· email</span>}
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
  )
}
