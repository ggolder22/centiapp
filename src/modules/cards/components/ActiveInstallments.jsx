import { Trash2 } from 'lucide-react'
import { useFinanceStore } from '../../../store/financeStore'
import { buildInstallments } from '../../../shared/lib/cardSchedule'
import { fmtMoney, fmtMonth } from '../../../shared/lib/format'

const today = () => new Date().toISOString().slice(0, 10)

export default function ActiveInstallments() {
  const cards = useFinanceStore((s) => s.cards)
  const cardPurchases = useFinanceStore((s) => s.cardPurchases)
  const deleteCardPurchase = useFinanceStore((s) => s.deleteCardPurchase)

  const byId = Object.fromEntries(cards.map((c) => [c.id, c]))
  const now = today()

  const rows = cardPurchases.map((p) => {
    const inst = buildInstallments(p, byId[p.card_id])
    const paid = inst.filter((i) => i.due_date <= now).length
    const pending = inst.slice(paid)
    return {
      ...p,
      paid,
      perInstallment: inst[0].amount,
      remaining: pending.reduce((s, i) => s + i.amount, 0),
      lastMonth: inst[inst.length - 1].due_date.slice(0, 7),
      done: pending.length === 0,
    }
  })
  const active = rows.filter((r) => !r.done)

  if (cardPurchases.length === 0) {
    return (
      <div className="bg-gray-800 rounded-xl p-8 text-center text-gray-500 text-sm">
        Sin consumos con tarjeta. Llegan solos desde los emails o cargalos a mano.
      </div>
    )
  }

  return (
    <div className="bg-gray-800 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-700">
        <h2 className="text-base font-semibold text-gray-100">Consumos pendientes de pago</h2>
        <p className="text-xs text-gray-500 mt-0.5">{active.length} con cuotas por vencer</p>
      </div>
      {active.length === 0 ? (
        <p className="px-5 py-6 text-sm text-gray-500">No hay cuotas pendientes.</p>
      ) : (
        <ul className="divide-y divide-gray-700">
          {active.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-5 py-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm text-gray-100 truncate">{r.description || r.merchant}</p>
                <p className="text-xs text-gray-500">
                  {r.purchase_date} · {r.category}
                  {byId[r.card_id]?.last4 && ` · ·${byId[r.card_id].last4}`}
                </p>
                {r.installments > 1 && (
                  <div className="flex items-center gap-2 mt-1.5">
                    <div className="flex gap-0.5">
                      {Array.from({ length: r.installments }, (_, i) => (
                        <span key={i} className={`h-1.5 w-3 rounded-sm ${i < r.paid ? 'bg-indigo-500' : 'bg-gray-600'}`} />
                      ))}
                    </div>
                    <span className="text-xs text-gray-500">
                      {r.paid}/{r.installments} · termina {fmtMonth(r.lastMonth)}
                    </span>
                  </div>
                )}
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-semibold text-rose-400">{fmtMoney(r.remaining, r.currency)}</p>
                {r.installments > 1 && (
                  <p className="text-xs text-gray-500">{fmtMoney(r.perInstallment, r.currency)}/mes</p>
                )}
              </div>
              <button
                onClick={() => deleteCardPurchase(r.id)}
                className="text-gray-600 hover:text-rose-400 transition-colors ml-1"
                title="Eliminar"
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
