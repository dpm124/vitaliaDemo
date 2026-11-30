import { CalendarHeart, FileText, Home, List, ListMusic, Music, TrendingUp, Wallet } from 'lucide-react'
import { eventsBackup } from './backup'
import type { AppModule } from '../../core/modules'
import { StoreProvider } from './store'
import { SummaryPage } from './pages/Summary'
import { EventsListPage } from './pages/EventsList'
import { EventDetailPage } from './pages/EventDetail'
import { GrowthPage } from './pages/Growth'
import { MusiciansPage } from './pages/Musicians'
import { MoneyPage } from './pages/Money'
import { DocumentsPage } from './pages/Documents'
import { DocumentEditPage } from './pages/DocumentEdit'
import { SongsPage } from './pages/Songs'

/** Módulo Eventos: cobros de clientes del negocio de eventos, aparte de Economía (tablas evt_*) */
export const eventsModule: AppModule = {
  id: 'events',
  name: 'Eventos',
  icon: CalendarHeart,
  logo: '/brand/eventos-96.webp',
  accent: { from: '#f9a8d4', to: '#9f1239' },
  backup: eventsBackup,
  base: '/eventos',
  Provider: StoreProvider,
  nav: [
    { path: '', label: 'Resumen', icon: Home },
    { path: 'lista', label: 'Eventos', icon: List },
    { path: 'dinero', label: 'Dinero', icon: Wallet },
    { path: 'musicos', label: 'Músicos', icon: Music },
    { path: 'canciones', label: 'Canciones', icon: ListMusic },
    { path: 'documentos', label: 'Docs', icon: FileText },
    { path: 'crecimiento', label: 'Crecer', icon: TrendingUp },
  ],
  routes: [
    { path: '', element: <SummaryPage /> },
    { path: 'lista', element: <EventsListPage /> },
    { path: 'evento/:id', element: <EventDetailPage /> },
    { path: 'dinero', element: <MoneyPage /> },
    { path: 'musicos', element: <MusiciansPage /> },
    { path: 'crecimiento', element: <GrowthPage /> },
    { path: 'documentos', element: <DocumentsPage /> },
    { path: 'canciones', element: <SongsPage /> },
    { path: 'documento/:id', element: <DocumentEditPage /> },
  ],
}
