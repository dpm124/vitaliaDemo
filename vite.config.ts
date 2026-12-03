import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Modo demo (DEMO=1): sin Supabase, navegación en memoria y, opcionalmente,
// datos de ejemplo cargables desde un JSON externo (DEMO_SEED=ruta). Los datos no se guardan en el repo.
const demo = process.env.DEMO === '1'
const seed = demo && process.env.DEMO_SEED ? readFileSync(process.env.DEMO_SEED, 'utf8') : 'null'

export default defineConfig({
  plugins: [react()],
  base: demo ? './' : '/',
  define: {
    __DEMO__: JSON.stringify(demo),
    __DEMO_SEED__: seed,
    // versión de la app (package.json), se ve en el menú de la cuenta
    __APP_VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version),
  },
})
