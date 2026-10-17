import { useState } from 'react'
import { CreditCard, Plus, Trash2 } from 'lucide-react'
import { useFinanceStore } from '../../../store/financeStore'

const inputCls =
  'bg-gray-700 rounded-lg px-2 py-1.5 text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500'

function DayInput({ value, onCommit, label }) {
  const [v, setV] = useState(value)
  return (
    <label className="text-xs text-gray-500 flex items-center gap-1.5">
      {label}
      <input
        type="number" min="1" max="31" value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => Number(v) !== value && Number(v) >= 1 && Number(v) <= 31 && onCommit(Number(v))}
        className={`${inputCls} w-14`}
      />
    </label>
  )
}

export default function CardManager() {
  const cards = useFinanceStore((s) => s.cards)
  const addCard = useFinanceStore((s) => s.addCard)
  const updateCard = useFinanceStore((s) => s.updateCard)
  const deleteCard = useFinanceStore((s) => s.deleteCard)
  const [name, setName] = useState('')
  const [last4, setLast4] = useState('')

  const handleAdd = async (e) => {
    e.preventDefault()
    if (!name.trim()) return
    await addCard({ name: name.trim(), last4: last4 || null })
    setName('')
    setLast4('')
  }

  const handleDelete = (card) => {
    if (confirm(`¿Eliminar ${card.name} y todos sus consumos?`)) deleteCard(card.id)
  }

  return (
    <div className="bg-gray-800 rounded-xl p-5 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-gray-100">Mis tarjetas</h2>
        <p className="text-xs text-gray-500 mt-0.5">El día de cierre define en qué resumen cae cada compra</p>
      </div>

      <ul className="space-y-3">
        {cards.map((c) => (
          <li key={c.id} className="bg-gray-900/50 rounded-lg p-3 space-y-2">
            <div className="flex items-center gap-2">
              <CreditCard size={14} className="text-indigo-400" />
              <span className="text-sm text-gray-100 flex-1 truncate">
                {c.name} {c.last4 && <span className="text-gray-500">·{c.last4}</span>}
              </span>
              <button onClick={() => handleDelete(c)} className="text-gray-600 hover:text-rose-400 transition-colors" title="Eliminar">
                <Trash2 size={13} />
              </button>
            </div>
            <div className="flex gap-4">
              <DayInput label="Cierre" value={c.closing_day} onCommit={(d) => updateCard(c.id, { closing_day: d })} />
              <DayInput label="Vence" value={c.due_day} onCommit={(d) => updateCard(c.id, { due_day: d })} />
            </div>
          </li>
        ))}
      </ul>

      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          placeholder="Nueva tarjeta" value={name} onChange={(e) => setName(e.target.value)}
          className={`${inputCls} flex-1 min-w-0`}
        />
        <input
          placeholder="Últ. 4" maxLength={4} value={last4}
          onChange={(e) => setLast4(e.target.value.replace(/\D/g, ''))}
          className={`${inputCls} w-16`}
        />
        <button type="submit" className="p-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors" title="Agregar">
          <Plus size={16} />
        </button>
      </form>
    </div>
  )
}
