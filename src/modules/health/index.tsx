import { CalendarDays, Dumbbell, HeartPulse, Settings as Cog, TrendingUp } from 'lucide-react'
import { healthBackup } from './backup'
import type { AppModule } from '../../core/modules'
import { StoreProvider } from './store'
import { TodayPage } from './pages/Today'
import { ProgressPage } from './pages/Progress'
import { HistoryPage } from './pages/History'
import { SettingsPage } from './pages/Settings'

/** Módulo Salud: entrenos del gimnasio, progresión, peso, creatina y agua (tablas health_*) */
export const healthModule: AppModule = {
  id: 'health',
  name: 'Salud',
  icon: HeartPulse,
  fullName: 'Salud y gimnasio',
  logo: '/brand/salud-96.webp',
  accent: { from: '#f87171', to: '#dc2626' },
  backup: healthBackup,
  base: '/salud',
  Provider: StoreProvider,
  nav: [
    { path: '', label: 'Hoy', icon: Dumbbell },
    { path: 'progreso', label: 'Progreso', icon: TrendingUp },
    { path: 'historial', label: 'Historial', icon: CalendarDays },
    { path: 'ajustes', label: 'Ajustes', icon: Cog },
  ],
  routes: [
    { path: '', element: <TodayPage /> },
    { path: 'progreso', element: <ProgressPage /> },
    { path: 'historial', element: <HistoryPage /> },
    { path: 'ajustes', element: <SettingsPage /> },
  ],
}
