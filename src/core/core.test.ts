import { describe, expect, it, vi } from 'vitest'
import { addMonths, money, monthName, monthRange, monthShort, parseAmount, shortDate } from './format'
import { checkPassword, MIN_PASSWORD, missingKinds, PASSWORD_SYMBOLS } from './password'
import { authError } from './errors'
import { backend, BackendError, isLocal, parseOAuthProviders } from './backend'
import { mapSupabaseError } from './backend/supabase'

describe('format', () => {
  it('lee importes en formato español e inglés', () => {
    expect(parseAmount('12,50')).toBe(12.5)
    expect(parseAmount('1.234,56 €')).toBe(1234.56)
    expect(parseAmount('12.5')).toBe(12.5)
    expect(parseAmount('abc')).toBeNaN()
  })
  it('suma meses cruzando años', () => {
    expect(addMonths('2026-11', 2)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(monthRange('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02'])
  })
  it('da nombres de mes y fechas cortas', () => {
    expect(monthName('2026-09')).toBe('septiembre 2026')
    expect(monthShort('2026-09')).toBe('sep 26')
    expect(shortDate('2026-11-05')).toBe('5/11')
    expect(money(1234.5)).toContain('1234,50')
  })
})

describe('política de contraseñas', () => {
  it(`exige al menos ${MIN_PASSWORD} caracteres`, () => {
    expect(checkPassword('Ab1!')).toMatch(/al menos/)
  })
  it('exige minúsculas, mayúsculas, números y símbolos, y dice qué falta', () => {
    expect(checkPassword('solominusculas12!')).toBe('Añade una mayúscula')
    expect(checkPassword('SOLOMAYUSCULAS12!')).toBe('Añade una minúscula')
    expect(checkPassword('SinNumerosAqui!!')).toBe('Añade un número')
    expect(checkPassword('SinSimbolos12345')).toBe('Añade un símbolo')
    expect(checkPassword('abcdefghijklmn')).toBe('Añade una mayúscula, un número y un símbolo')
    expect(checkPassword('123456789012345')).toBe('Añade una minúscula, una mayúscula y un símbolo')
  })
  it('solo cuenta los símbolos que acepta Supabase', () => {
    expect(missingKinds('Ventana€Azul1987')).toEqual(['un símbolo'])
    for (const c of PASSWORD_SYMBOLS) expect(missingKinds(`Ventana${c}Azul1987`)).toEqual([])
  })
  it('rechaza contraseñas comunes y sus variantes', () => {
    expect(checkPassword('Contraseña123!')).toMatch(/común/)
    expect(checkPassword('Password123!!')).toMatch(/común/)
  })
  it('rechaza contraseñas con el email dentro', () => {
    expect(checkPassword('Diegoperez2026!', 'diegoperez@correo.es')).toMatch(/email/)
  })
  it('rechaza más de 72 caracteres (límite de bcrypt)', () => {
    expect(checkPassword('Aa1!'.repeat(19))).toMatch(/máximo/)
  })
  it('acepta una contraseña robusta', () => {
    expect(checkPassword('Ventana-Azul-1987-tren', 'diego@correo.es')).toBeNull()
  })
})

describe('mensajes de error', () => {
  it('el adaptador de Supabase traduce sus errores a códigos comunes', () => {
    expect(mapSupabaseError({ message: 'Invalid login credentials' }).code).toBe('invalid_credentials')
    expect(mapSupabaseError({ message: 'Email rate limit exceeded', code: 'over_email_send_rate_limit' }).code).toBe('rate_limited')
    expect(mapSupabaseError({ message: 'Invalid TOTP code entered' }).code).toBe('invalid_code')
    expect(mapSupabaseError({ message: 'Password should contain at least one character of each', code: 'weak_password' }).code).toBe('weak_password')
    expect(mapSupabaseError({ message: 'Failed to fetch' }).code).toBe('network')
    expect(mapSupabaseError({ message: 'duplicate key value violates unique constraint "x"' }).code).toBe('unknown')
  })
  it('no revela detalles internos', () => {
    expect(authError(new BackendError('invalid_credentials'))).toBe('Email o contraseña incorrectos')
    expect(authError(mapSupabaseError({ message: 'Email rate limit exceeded' }))).toMatch(/Demasiados intentos/)
    expect(authError(mapSupabaseError({ message: 'duplicate key value violates unique constraint "x"' }))).toBe('No se ha podido completar. Inténtalo de nuevo.')
    expect(authError(new Error('relation "econ_x" does not exist'))).toBe('No se ha podido completar. Inténtalo de nuevo.')
  })
})

describe('proveedor de backend', () => {
  it('sin configuración usa el adaptador local, sin cuentas', () => {
    expect(backend.name).toBe('local')
    expect(backend.auth).toBeNull()
    expect(isLocal).toBe(true)
  })
  it('el botón de Google se puede quitar con VITE_OAUTH_PROVIDERS', () => {
    expect(parseOAuthProviders(undefined)).toEqual(['google'])
    expect(parseOAuthProviders('')).toEqual([])
    expect(parseOAuthProviders(' Google , github')).toEqual(['google'])
  })
  it('el adaptador local guarda y lee con ids únicos', async () => {
    const mem = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) })
    const repo = backend.repo<{ t: { id: string; n: number } }>('test_')
    const [a, b] = await repo.insert('t', [{ n: 1 }, { n: 2 }])
    expect(a.id).not.toBe(b.id)
    expect((await repo.list('t')).map((r) => r.n)).toEqual([1, 2])
    await repo.update('t', a.id, { n: 10 })
    await repo.remove('t', b.id)
    expect(await repo.list('t')).toEqual([{ id: a.id, n: 10 }])
    // upsert: sustituye la fila con la misma clave
    const snaps = backend.repo<{ s: { id: string; pos: string; date: string; v: number } }>('test_')
    const [first] = await snaps.insert('s', [{ pos: 'p', date: '2026-11-01', v: 1 }])
    const [again] = await snaps.insert('s', [{ pos: 'p', date: '2026-11-01', v: 2 }], 'pos,date')
    expect((await snaps.list('s')).map((r) => r.v)).toEqual([2])
    // como en la base de datos: la fila conserva su id (lo que apunta a ella sigue valiendo)
    expect(again.id).toBe(first.id)
    await snaps.insert('s', [{ pos: 'q', date: '2026-11-01', v: 3 }], 'pos,date')
    expect(await snaps.list('s')).toHaveLength(2)
    // documento único por usuario
    expect(await repo.getDoc('cfg', { modo: 'fijo', x: 0 })).toEqual({ modo: 'fijo', x: 0 })
    await repo.setDoc('cfg', { modo: 'porcentaje', x: 5 })
    expect(await repo.getDoc('cfg', { modo: 'fijo', x: 0 })).toEqual({ modo: 'porcentaje', x: 5 })
  })
  it('el adaptador local avisa si el navegador no deja guardar', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    })
    await expect(backend.repo<{ t: { id: string } }>('x_').insert('t', [{}])).rejects.toThrow(/No se pueden guardar/)
  })
})
