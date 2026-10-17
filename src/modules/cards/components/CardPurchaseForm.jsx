import { useState } from 'react'
import { PlusCircle } from 'lucide-react'
import { useFinanceStore, CATEGORIES } from '../../../store/financeStore'

const today = () => new Date().toISOString().slice(0, 10)
const empty = { card_id: '', merchant: '', amount: '', currency: 'ARS', installments: '1', category: '', purchase_date: today() }

const inputCls =
  'w-full bg-gray-700 rounded-lg px-3 py-2 text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500'

export default function CardPurchaseForm() {
  const cards = useFinanceStore((s) => s.cards)
  const addCardPurchase = useFinanceStore((s) => s.addCardPurchase)
  const [form, setForm] = useState(empty)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const set = (field, value) => setForm((f) => ({ ...f, [field]: value }))
  const cardId = form.card_id || cards[0]?.id || ''

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!cardId) { setError('Primero agregá una tarjeta'); return }
    if (!form.merchant.trim()) { setError('Indicá el comercio'); return }
    if (!form.amount || Number(form.amount) <= 0) { setError('Ingresá un monto válido'); return }
    if (!form.category) { setError('Seleccioná una categoría'); return }
    setLoading(true)
    const { error: err } = await addCardPurchase({
      ...form,
      card_id: cardId,
      merchant: form.merchant.trim().toUpperCase(),
      amount: Number(form.amount),
      installments: Math.max(1, Number(form.installments) || 1),
    })
    setLoading(false)
    if (err) { setError(err.message); return }
    setForm({ ...empty, card_id: cardId })
    setError('')
  }

  const perInstallment = Number(form.amount) / Math.max(1, Number(form.installments) || 1)

  return (
    <form onSubmit={handleSubmit} className="bg-gray-800 rounded-xl p-5 space-y-4">
      <h2 className="text-base font-semibold text-gray-100">Nuevo consumo con tarjeta</h2>

      <div>
        <label className="block text-xs text-gray-400 mb-1">Tarjeta</label>
        <select value={cardId} onChange={(e) => set('card_id', e.target.value)} className={inputCls}>
          {cards.length === 0 && <option value="">Sin tarjetas</option>}
          {cards.map((c) => <option key={c.id} value={c.id}>{c.name}{c.last4 && ` ·${c.last4}`}</option>)}
        </select>
      </div>

      <div>
        <label className="block text-xs text-gray-400 mb-1">Comercio</label>
        <input value={form.merchant} onChange={(e) => set('merchant', e.target.value)} className={inputCls} />
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <div>
          <label className="block text-xs text-gray-400 mb-1">Monto total</label>
          <input
            type="number" min="0" step="0.01" placeholder="0.00"
            value={form.amount} onChange={(e) => set('amount', e.target.value)} className={inputCls}
          />
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">Moneda</label>
          <select value={form.currency} onChange={(e) => set('currency', e.target.value)} className={inputCls}>
            <option>ARS</option>
            <option>USD</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-xs text-gray-400 mb-1">Cuotas</label>
          <select value={form.installments} onChange={(e) => set('installments', e.target.value)} className={inputCls}>
            {[1, 2, 3, 4, 5, 6, 9, 10, 12, 18, 24].map((n) => <option key={n}>{n}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">Fecha</label>
          <input type="date" value={form.purchase_date} onChange={(e) => set('purchase_date', e.target.value)} className={inputCls} />
        </div>
      </div>
      {Number(form.installments) > 1 && perInstallment > 0 && (
        <p className="text-xs text-gray-500 -mt-2">
          {form.installments} cuotas de {perInstallment.toLocaleString('es-AR', { maximumFractionDigits: 2 })} {form.currency}
        </p>
      )}

      <div>
        <label className="block text-xs text-gray-400 mb-1">Categoría</label>
        <select value={form.category} onChange={(e) => set('category', e.target.value)} className={inputCls}>
          <option value="">Seleccionar...</option>
          {CATEGORIES.expense.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>

      {error && <p className="text-rose-400 text-xs">{error}</p>}

      <button
        type="submit" disabled={loading}
        className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white py-2.5 rounded-lg text-sm font-medium transition-colors"
      >
        <PlusCircle size={16} />
        {loading ? 'Guardando...' : 'Agregar'}
      </button>
    </form>
  )
}
