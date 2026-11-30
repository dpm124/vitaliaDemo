import { CalendarDays, CalendarClock, GraduationCap, Settings as Cog, Table2, Trophy } from 'lucide-react'
import { uniBackup } from './backup'
import type { AppModule } from '../../core/modules'
import { StoreProvider } from './store'
import { TodayPage } from './pages/Today'
import { CalendarPage } from './pages/Calendar'
import { SchedulePage } from './pages/Schedule'
import { GradesPage } from './pages/Grades'
import { SettingsPage } from './pages/Settings'

/** Módulo Uni: entregas y exámenes, calendario, horario, notas y plan de estudio (tablas uni_*) */
export const uniModule: AppModule = {
  id: 'uni',
  name: 'Uni',
  icon: GraduationCap,
  fullName: 'Universidad',
  logo: '/brand/uni-96.webp',
  accent: { from: '#4ade80', to: '#16a34a' },
  backup: uniBackup,
  base: '/uni',
  Provider: StoreProvider,
  nav: [
    { path: '', label: 'Hoy', icon: CalendarClock },
    { path: 'calendario', label: 'Calendario', icon: CalendarDays },
    { path: 'horario', label: 'Horario', icon: Table2 },
    { path: 'notas', label: 'Notas', icon: Trophy },
    { path: 'ajustes', label: 'Ajustes', icon: Cog },
  ],
  routes: [
    { path: '', element: <TodayPage /> },
    { path: 'calendario', element: <CalendarPage /> },
    { path: 'horario', element: <SchedulePage /> },
    { path: 'notas', element: <GradesPage /> },
    { path: 'ajustes', element: <SettingsPage /> },
  ],
}
