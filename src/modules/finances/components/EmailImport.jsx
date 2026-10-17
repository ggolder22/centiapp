import { useMemo, useState } from 'react'
import { Mail } from 'lucide-react'
import { useFinanceStore } from '../../../store/financeStore'
import { parseSantanderEmail } from '../../../shared/lib/santanderParser'
import { fmtMoney } from '../../../shared/lib/format'

const KIND_LABEL = { purchase: 'Consumo con tarjeta', auto_debit: 'Débito automático', transfer: 'Transferencia' }

const RESULT_MSG = {
  created: { text: 'Movimiento cargado. Revisá la categoría arriba si hace falta.', cls: 'text-emerald-400' },
  duplicate: { text: 'Este email ya estaba cargado.', cls: 'text-amber-400' },
  ignored: { text: 'No reconocí el formato del email.', cls: 'text-rose-400' },
}

export default function EmailImport() {
  const importEmail = useFinanceStore((s) => s.importEmail)
  const [text, setText] = useState('')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)

  const parsed = useMemo(() => parseSantanderEmail(text), [text])

  const handleImport = async () => {
    setLoading(true)
    try {
      const res = await importEmail(text)
      setResult(RESULT_MSG[res.status])
      if (res.status !== 'ignored') setText('')
    } catch (e) {
      setResult({ text: `Error: ${e.message}`, cls: 'text-rose-400' })
    }
    setLoading(false)
  }

  return (
    <div className="bg-gray-800 rounded-xl p-5 space-y-3">
      <div className="flex items-center gap-2">
        <Mail size={16} className="text-indigo-400" />
        <h2 className="text-base font-semibold text-gray-100">Importar email de Santander</h2>
      </div>
      <p className="text-xs text-gray-400">Copiá el contenido del aviso y pegalo acá.</p>

      <textarea
        rows={4} value={text}
        onChange={(e) => { setText(e.target.value); setResult(null) }}
        placeholder="Te acercamos el detalle de tu consumo con la Tarjeta Santander…"
        className="w-full bg-gray-700 rounded-lg px-3 py-2 text-gray-100 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
      />

      {text && !parsed && <p className="text-xs text-rose-400">No reconozco este formato todavía.</p>}

      {parsed && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs bg-gray-900/60 rounded-lg p-3">
          <dt className="text-gray-500">Tipo</dt><dd className="text-gray-200">{KIND_LABEL[parsed.kind]}</dd>
          <dt className="text-gray-500">Monto</dt><dd className="text-gray-200">{fmtMoney(parsed.amount, parsed.currency)}</dd>
          <dt className="text-gray-500">{parsed.kind === 'transfer' ? 'Destino' : 'Comercio'}</dt>
          <dd className="text-gray-200 truncate">{parsed.merchant}</dd>
          {parsed.card && <><dt className="text-gray-500">Tarjeta</dt><dd className="text-gray-200">{parsed.card.label} ·{parsed.card.last4}</dd></>}
          {parsed.installments > 1 && <><dt className="text-gray-500">Cuotas</dt><dd className="text-gray-200">{parsed.installments}</dd></>}
          <dt className="text-gray-500">Fecha</dt><dd className="text-gray-200">{parsed.date ?? 'hoy'}</dd>
        </dl>
      )}

      {result && <p className={`text-xs ${result.cls}`}>{result.text}</p>}

      <button
        type="button" onClick={handleImport} disabled={!parsed || loading}
        className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white py-2 rounded-lg text-sm font-medium transition-colors"
      >
        {loading ? 'Cargando...' : 'Cargar movimiento'}
      </button>
    </div>
  )
}
