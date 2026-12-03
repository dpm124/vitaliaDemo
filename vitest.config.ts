import { defineConfig } from 'vitest/config'

export default defineConfig({
  define: { __DEMO__: 'false', __DEMO_SEED__: 'null', __APP_VERSION__: '"test"' },
  test: {
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      // Lógica de negocio y seguridad (cálculos, validación, contraseñas). La interfaz se prueba aparte en el navegador.
      include: ['src/core/format.ts', 'src/core/password.ts', 'src/core/errors.ts', 'src/core/backend/local.ts', 'src/modules/economy/calc.ts', 'src/modules/economy/validate.ts', 'src/modules/health/calc.ts', 'src/modules/health/validate.ts', 'src/modules/health/sync.ts'],
      reporter: ['text', 'lcov'],
      thresholds: { lines: 80, functions: 80, branches: 70, statements: 80 },
    },
  },
})
