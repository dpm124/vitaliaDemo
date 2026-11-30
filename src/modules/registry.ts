import type { AppModule } from '../core/modules'
import { economyModule } from './economy'
import { healthModule } from './health'
import { uniModule } from './uni'
import { eventsModule } from './events'

/** Módulos disponibles en la app. Para añadir uno nuevo (agenda...), impórtalo y añádelo aquí. */
// El orden es el del menú de inicio
export const MODULES: AppModule[] = [uniModule, economyModule, healthModule, eventsModule]
