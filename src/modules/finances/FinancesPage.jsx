import { useEffect, useState } from 'react'
import { useFinanceStore } from '../../store/financeStore'
import SummaryCards from './components/SummaryCards'
import TransactionForm from './components/TransactionForm'
import TransactionList from './components/TransactionList'
import ReviewInbox from './components/ReviewInbox'
import EmailImport from './components/EmailImport'

const currentMonth = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export default function FinancesPage() {
  const fetchFinance = useFinanceStore((s) => s.fetchFinance)
  // Mes que se está viendo ('YYYY-MM') o 'all' para todo el historial.
  const [month, setMonth] = useState(currentMonth)
  const range = month === 'all' ? undefined : { from: `${month}-01`, to: `${month}-31` }

  useEffect(() => { fetchFinance() }, [fetchFinance])

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-gray-100">Finanzas</h1>
        <p className="text-sm text-gray-400 mt-1">Registrá tus ingresos y gastos</p>
      </div>

      <SummaryCards range={range} />

      <ReviewInbox />

      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-start">
        <div className="space-y-6">
          <TransactionForm />
          <EmailImport />
        </div>
        <TransactionList month={month} onMonthChange={setMonth} />
      </div>
    </div>
  )
}
