import { useState } from 'react'
import { Check, Trash2, Inbox, CreditCard } from 'lucide-react'
import { useFinanceStore, CATEGORIES } from '../../../store/financeStore'
import { fmtMoney } from '../../../shared/lib/format'

function ReviewRow({ item }) {
  const confirmReview = useFinanceStore((s) => s.confirmReview)
  const deleteTransaction = useFinanceStore((s) => s.deleteTransaction)
  const deleteCardPurchase = useFinanceStore((s) => s.deleteCardPurchase)
  const [category, setCategory] = useState(item.category)
  const [description, setDescription] = useState(item.description || item.merchant || '')
  const [saving, setSaving] = useState(false)

  const handleConfirm = async () => {
    setSaving(true)
    await confirmReview(item, { category, description })
    setSaving(false)
  }

  const handleDelete = () =>
    item.kind === 'card' ? deleteCardPurchase(item.id) : deleteTransaction(item.id)

  const isTransfer = item.kind === 'tx' && /^Transferencia/.test(item.description ?? '')

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3">
      <div className="flex-1 min-w-[200px]">
        <div className="flex items-center gap-1.5">
          {item.kind === 'card' && <CreditCard size={13} className="text-indigo-400 shrink-0" />}
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleConfirm()}
            placeholder={isTransfer ? 'Motivo / a quién (ej. Alquiler - Juan Pérez)' : 'Descripción'}
            className="w-full bg-transparent border-b border-gray-600 hover:border-gray-500 focus:border-indigo-500 text-sm text-gray-100 py-0.5 focus:outline-none"
          />
        </div>
        <p className="text-xs text-gray-500 mt-1">
          {item.date}
          {item.merchant && ` · ${isTransfer ? 'CUIT/CUIL ' : ''}${item.merchant}`}
          {item.installments > 1 && ` · ${item.installments} cuotas`}
        </p>
      </div>
      <span className={`text-sm font-semibold ${item.type === 'income' ? 'text-emerald-400' : 'text-rose-400'}`}>
        {fmtMoney(item.amount, item.currency)}
      </span>
      <select
        value={category} onChange={(e) => setCategory(e.target.value)}
        className="bg-gray-700 rounded-lg px-2 py-1.5 text-gray-100 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
      >
        {CATEGORIES[item.type].map((c) => <option key={c}>{c}</option>)}
      </select>
      <button
        onClick={handleConfirm} disabled={saving} title="Confirmar y recordar para este comercio"
        className="p-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white transition-colors"
      >
        <Check size={14} />
      </button>
      <button onClick={handleDelete} title="Descartar" className="text-gray-500 hover:text-rose-400 transition-colors">
        <Trash2 size={14} />
      </button>
    </li>
  )
}

export default function ReviewInbox() {
  const transactions = useFinanceStore((s) => s.transactions)
  const cardPurchases = useFinanceStore((s) => s.cardPurchases)

  const items = [
    ...transactions.filter((t) => t.needs_review).map((t) => ({ ...t, kind: 'tx' })),
    ...cardPurchases
      .filter((p) => p.needs_review)
      .map((p) => ({ ...p, kind: 'card', type: 'expense', date: p.purchase_date })),
  ].sort((a, b) => b.date.localeCompare(a.date))

  if (items.length === 0) return null

  return (
    <div className="bg-gray-800 rounded-xl overflow-hidden border border-amber-500/30">
      <div className="px-5 py-4 border-b border-gray-700 flex items-center gap-2">
        <Inbox size={16} className="text-amber-400" />
        <h2 className="text-base font-semibold text-gray-100">A revisar</h2>
        <span className="text-xs bg-amber-500/20 text-amber-300 rounded-full px-2 py-0.5">{items.length}</span>
        <p className="text-xs text-gray-500 ml-auto hidden sm:block">Descripción y categoría se recuerdan para ese comercio o destinatario</p>
      </div>
      <ul className="divide-y divide-gray-700">
        {items.map((item) => <ReviewRow key={`${item.kind}-${item.id}`} item={item} />)}
      </ul>
    </div>
  )
}
