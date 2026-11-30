import type { ReactNode } from 'react'
import { Home, List, Landmark, Settings as Cog, Wallet } from 'lucide-react'
import { economyBackup } from './backup'
import type { AppModule } from '../../core/modules'
import { StoreProvider } from './store'
import { ViewProvider } from './view'
import { HomePage } from './pages/Home'
import { MovementsPage } from './pages/Movements'
import { WealthPage } from './pages/Wealth'
import { SettingsPage } from './pages/Settings'
import { SettlementPage } from './pages/Settlement'

function Provider({ children }: { children: ReactNode }) {
  return (
    <StoreProvider>
      <ViewProvider>{children}</ViewProvider>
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
    { path: 'patrimonio', label: 'Patrimonio', icon: Landmark },
    { path: 'ajustes', label: 'Ajustes', icon: Cog },
  ],
  routes: [
    { path: '', element: <HomePage /> },
    { path: 'movimientos', element: <MovementsPage /> },
    { path: 'patrimonio', element: <WealthPage /> },
    { path: 'ajustes', element: <SettingsPage /> },
    { path: 'liquidacion/:id', element: <SettlementPage /> },
  ],
}
