import { describe, expect, it } from 'vitest'
import { autoColor, customColor, hexToHsl, hslToHex, luminance, MAX_LUM, MIN_LUM, PALETTE, toneOf } from './colors'

describe('colores de categoría', () => {
  it('la paleta son colores #rrggbb distintos y conserva los de antes', () => {
    expect(new Set(PALETTE).size).toBe(PALETTE.length)
    PALETTE.forEach((c) => expect(c).toMatch(/^#[0-9a-f]{6}$/))
    for (const old of ['#6366f1', '#0ea5e9', '#10b981', '#22c55e', '#eab308', '#f97316', '#ef4444', '#ec4899', '#a855f7', '#64748b']) expect(PALETTE).toContain(old)
  })

  it('convierte entre hex y hsl', () => {
    expect(hslToHex(0, 100, 50)).toBe('#ff0000')
    expect(hexToHsl('#ff0000')).toEqual({ h: 0, s: 100, l: 50 })
    expect(hexToHsl('#808080').s).toBe(0)
    expect(hexToHsl('roto')).toEqual({ h: 230, s: 70, l: 50 })
  })

  it('el color a medida siempre tiene buen contraste en claro y oscuro', () => {
    for (let h = 0; h < 360; h += 15)
      for (const t of [0, 50, 100]) {
        const c = customColor(h, t)
        expect(c).toMatch(/^#[0-9a-f]{6}$/)
        expect(luminance(c)).toBeLessThanOrEqual(MAX_LUM)
        expect(luminance(c)).toBeGreaterThanOrEqual(MIN_LUM)
      }
  })

  it('el tono oscuro es más oscuro que el claro', () => {
    expect(luminance(customColor(210, 100))).toBeLessThan(luminance(customColor(210, 0)))
  })

  it('recupera gama y tono de un color hecho a mano', () => {
    const { hue } = toneOf(customColor(140, 40))
    expect(Math.abs(hue - 140)).toBeLessThanOrEqual(2)
  })

  it('el color automático rota por la paleta', () => {
    expect(PALETTE).toContain(autoColor(0))
    expect(autoColor(0)).not.toBe(autoColor(1))
  })
})
