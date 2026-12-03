import type { ReactNode } from 'react'
import { ChartColumn, Home, List, Landmark, PackageOpen, Receipt, Settings as Cog, Wallet } from 'lucide-react'
import { economyBackup } from './backup'
import { ScrollTopButton } from '../../core/ui'
import type { AppModule } from '../../core/modules'
import { StoreProvider } from './store'
import { ViewProvider } from './view'
import { HomePage } from './pages/Home'
import { MovementsPage } from './pages/Movements'
import { BalancePage } from './pages/Balance'
import { WealthPage } from './pages/Wealth'
import { SettingsPage } from './pages/Settings'
import { SettlementPage } from './pages/Settlement'
import { BillsPage } from './pages/Bills'
import { BillPage } from './pages/Bill'
import { BillSheetPage } from './pages/BillSheet'
import { ReturnsPage } from './pages/Returns'

function Provider({ children }: { children: ReactNode }) {
  return (
    <StoreProvider>
      <ViewProvider>
        {children}
        <ScrollTopButton />
      </ViewProvider>
    </StoreProvider>
  )
}

export const economyModule: AppModule = {
  id: 'economy',
  name: 'Economía',
  icon: Wallet,
  logo: '/brand/economia-96.webp',
  accent: { from: '#fbbf24', to: '#f97316' },
  backup: economyBackup,
  base: '/economia',
  Provider,
  nav: [
    { path: '', label: 'Inicio', icon: Home },
    { path: 'movimientos', label: 'Movimientos', icon: List },
    { path: 'balance', label: 'Balance', icon: ChartColumn },
    { path: 'cobros', label: 'Cobros', icon: Receipt },
    { path: 'devoluciones', label: 'Devolver', icon: PackageOpen },
    { path: 'patrimonio', label: 'Patrimonio', icon: Landmark },
    { path: 'ajustes', label: 'Ajustes', icon: Cog },
  ],
  routes: [
    { path: '', element: <HomePage /> },
    { path: 'movimientos', element: <MovementsPage /> },
    { path: 'balance', element: <BalancePage /> },
    { path: 'patrimonio', element: <WealthPage /> },
    { path: 'ajustes', element: <SettingsPage /> },
    { path: 'liquidacion/:id', element: <SettlementPage /> },
    { path: 'cobros', element: <BillsPage /> },
    { path: 'cobros/:id', element: <BillPage /> },
    { path: 'cobros/:id/listado', element: <BillSheetPage /> },
    { path: 'devoluciones', element: <ReturnsPage /> },
  ],
}
