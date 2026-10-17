import { useEffect } from 'react'
import { useFinanceStore } from '../../store/financeStore'
import SummaryCards from './components/SummaryCards'
import TransactionForm from './components/TransactionForm'
import TransactionList from './components/TransactionList'
import ReviewInbox from './components/ReviewInbox'
import EmailImport from './components/EmailImport'

export default function FinancesPage() {
  const fetchFinance = useFinanceStore((s) => s.fetchFinance)

  useEffect(() => { fetchFinance() }, [fetchFinance])

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-gray-100">Finanzas</h1>
        <p className="text-sm text-gray-400 mt-1">Registrá tus ingresos y gastos</p>
      </div>

      <SummaryCards />

      <ReviewInbox />

      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-start">
        <div className="space-y-6">
          <TransactionForm />
          <EmailImport />
        </div>
        <TransactionList />
      </div>
    </div>
  )
}
