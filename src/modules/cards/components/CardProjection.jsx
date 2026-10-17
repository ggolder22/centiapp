import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useFinanceStore } from '../../../store/financeStore'
import { fmtMoney, fmtMonth } from '../../../shared/lib/format'

export default function CardProjection() {
  const getCardProjection = useFinanceStore((s) => s.getCardProjection)
  const cards = useFinanceStore((s) => s.cards)
  useFinanceStore((s) => s.cardPurchases)
  const [open, setOpen] = useState(null)

  const rows = getCardProjection(6)
  const maxARS = Math.max(1, ...rows.map((r) => r.ARS))
  const cardName = Object.fromEntries(cards.map((c) => [c.id, c.last4 ? `·${c.last4}` : c.name]))

  return (
    <div className="bg-gray-800 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-700">
        <h2 className="text-base font-semibold text-gray-100">A pagar por mes</h2>
        <p className="text-xs text-gray-500 mt-0.5">Suma de las cuotas que vencen en cada resumen</p>
      </div>
      <ul className="divide-y divide-gray-700">
        {rows.map((r) => (
          <li key={r.month}>
            <button
              onClick={() => setOpen(open === r.month ? null : r.month)}
              disabled={r.items.length === 0}
              className="w-full flex items-center gap-3 px-5 py-3 text-left disabled:cursor-default"
            >
              <span className="w-20 shrink-0 text-sm text-gray-300 capitalize">{fmtMonth(r.month)}</span>
              <div className="flex-1 h-2 bg-gray-700 rounded-full overflow-hidden">
                <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${(r.ARS / maxARS) * 100}%` }} />
              </div>
              <span className="text-right text-sm font-semibold text-gray-100 w-32 shrink-0">
                {fmtMoney(r.ARS, 'ARS', { maximumFractionDigits: 0 })}
                {r.USD > 0 && <span className="block text-xs font-normal text-sky-400">+ {fmtMoney(r.USD, 'USD')}</span>}
              </span>
              <ChevronDown
                size={14}
                className={`text-gray-500 transition-transform ${r.items.length === 0 ? 'invisible' : ''} ${open === r.month ? 'rotate-180' : ''}`}
              />
            </button>
            {open === r.month && (
              <ul className="bg-gray-900/50 px-5 py-2 space-y-1">
                {r.items.map((i) => (
                  <li key={`${i.purchase_id}-${i.number}`} className="flex justify-between gap-3 text-xs">
                    <span className="text-gray-400 truncate">
                      {i.merchant} <span className="text-gray-600">{cardName[i.card_id]}</span>
                    </span>
                    <span className="text-gray-300 shrink-0">
                      {i.of > 1 && <span className="text-gray-500 mr-2">{i.number}/{i.of}</span>}
                      {fmtMoney(i.amount, i.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
