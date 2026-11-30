import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addMonths, monthName } from '../../../core/format'
import { useStore } from '../store'
import { useView } from '../view'

export function MonthPicker() {
  const { month, setMonth } = useView()
  return (
    <div className="flex items-center gap-1">
      <button className="rounded-full p-2 hover:bg-slate-200/60 dark:hover:bg-slate-800" onClick={() => setMonth(addMonths(month, -1))} aria-label="Mes anterior">
        <ChevronLeft size={20} />
      </button>
      <span className="min-w-34 text-center font-semibold capitalize">{monthName(month)}</span>
      <button className="rounded-full p-2 hover:bg-slate-200/60 dark:hover:bg-slate-800" onClick={() => setMonth(addMonths(month, 1))} aria-label="Mes siguiente">
        <ChevronRight size={20} />
      </button>
    </div>
  )
}

export function EconomyChips({ allowAll = true }: { allowAll?: boolean }) {
  const { data } = useStore()
  const { economyId, setEconomyId } = useView()
  const list = [...data.economies].sort((a, b) => a.sort - b.sort)
  const current = !allowAll && economyId === 'all' ? list[0]?.id : economyId
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {allowAll && (
        <button
          className={`chip ${current === 'all' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800'}`}
          onClick={() => setEconomyId('all')}
        >
          Todas
        </button>
      )}
      {list.map((e) => (
        <button
          key={e.id}
          className={`chip ${current === e.id ? 'text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800'}`}
          style={current === e.id ? { background: e.color } : undefined}
          onClick={() => setEconomyId(e.id)}
        >
          {e.name}
        </button>
      ))}
    </div>
  )
}
