import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Printer } from 'lucide-react'
import { money, monthName, monthShort, thisMonth } from '../../../core/format'
import { Empty } from '../../../core/ui'
import { settlement, settlementText } from '../calc'
import { useStore } from '../store'
import { useView } from '../view'
import { useAuth } from '../../../core/auth'

export function SettlementPage() {
  const { id } = useParams()
  const { data } = useStore()
  const { month } = useView()
  const { user } = useAuth()
  const eco = data.economies.find((e) => e.id === id)
  if (!eco) return <Empty>Esta economía no existe.</Empty>
  const until = month > thisMonth() ? month : thisMonth()
  const rows = settlement(data.transactions, eco, until).reverse()
  const now = rows.find((r) => r.month === thisMonth()) ?? rows[0]
  const who = eco.settlement_label || 'quien la paga'

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between">
        <Link to="/economia" className="flex items-center gap-1 text-sm muted"><ArrowLeft size={16} /> Inicio</Link>
        {!__DEMO__ && <button className="btn-ghost py-2 text-sm" onClick={() => window.print()}><Printer size={16} /> PDF / imprimir</button>}
      </div>
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Cuentas de {eco.name}</h1>
        <p className="muted">Con {who}</p>
      </div>
      {now ? (
        <div className="card text-center" style={{ borderTop: `4px solid ${eco.color}` }}>
          <div className="text-sm muted">Acumulado hasta {monthName(now.month)}</div>
          <div className={`mt-1 text-2xl font-bold ${now.balance < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{settlementText(now.balance, who, user?.name)}</div>
          <p className="mx-auto mt-2 max-w-sm text-sm muted">
            {now.balance > 0
              ? 'Te ha sobrado dinero suyo. Si no se lo devuelves, se descuenta automáticamente del mes siguiente.'
              : now.balance < 0
                ? 'Has gastado más de lo que te han dado. Esta cantidad se arrastra al mes siguiente hasta que te la paguen.'
                : 'Lo recibido y lo gastado cuadran.'}
          </p>
        </div>
      ) : (
        <Empty>Aún no hay movimientos en esta economía.</Empty>
      )}
      {rows.length > 0 && (
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-[13px] sm:text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide muted dark:border-slate-800">
                <th className="px-2 py-2.5">Mes</th>
                <th className="px-2 py-2.5 text-right">Venía</th>
                <th className="px-2 py-2.5 text-right">Recibido</th>
                <th className="px-2 py-2.5 text-right">Gastado</th>
                <th className="px-2 py-2.5 text-right">Saldo</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {rows.map((r) => (
                <tr key={r.month} className="border-b border-slate-50 last:border-0 dark:border-slate-800/60">
                  <td className="px-2 py-2.5 pl-3 font-medium capitalize whitespace-nowrap">{monthShort(r.month)}</td>
                  <td className="px-2 py-2.5 text-right muted">{money(r.carry)}</td>
                  <td className="px-2 py-2.5 text-right text-emerald-600 dark:text-emerald-400">{money(r.income)}</td>
                  <td className="px-2 py-2.5 text-right">{money(r.expense)}</td>
                  <td className={`px-2 py-2.5 pr-3 text-right font-semibold ${r.balance < 0 ? 'text-rose-600 dark:text-rose-400' : ''}`}>{money(r.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-2 py-2.5 text-xs muted">El saldo es acumulado: suma lo que venía de meses anteriores. Positivo: te sobra dinero suyo. Negativo: te lo tienen que pagar a ti.</p>
        </div>
      )}
    </div>
  )
}
