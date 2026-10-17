import { useEffect } from 'react'
import { useFinanceStore } from '../../store/financeStore'
import CardProjection from './components/CardProjection'
import ActiveInstallments from './components/ActiveInstallments'
import CardManager from './components/CardManager'
import CardPurchaseForm from './components/CardPurchaseForm'

export default function CardsPage() {
  const fetchFinance = useFinanceStore((s) => s.fetchFinance)

  useEffect(() => { fetchFinance() }, [fetchFinance])

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-gray-100">Tarjetas</h1>
        <p className="text-sm text-gray-400 mt-1">Cuotas y cuánto vas a pagar en los próximos meses</p>
      </div>

      <CardProjection />

      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-start">
        <div className="space-y-6">
          <CardPurchaseForm />
          <CardManager />
        </div>
        <ActiveInstallments />
      </div>
    </div>
  )
}
