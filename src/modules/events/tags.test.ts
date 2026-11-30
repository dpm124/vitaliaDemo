import { describe, expect, it } from 'vitest'
import { monthGrid, moveSong, nextPosition, setlist, tagDiff, tagsByEvent } from './tags'
import type { EventSong } from './types'

const song = (id: string, moment: EventSong['moment'], position: number, event_id = 'e1'): EventSong => ({ id, event_id, song_id: `s-${id}`, moment, position })

describe('etiquetas', () => {
  it('agrupa las etiquetas por evento, ordenadas por nombre', () => {
    const tags = [
      { id: 't1', name: 'Cóctel', color: 'amber' },
      { id: 't2', name: 'Boda', color: 'rose' },
    ]
    const m = tagsByEvent(tags, [
      { id: 'l1', event_id: 'e1', tag_id: 't1' },
      { id: 'l2', event_id: 'e1', tag_id: 't2' },
      { id: 'l3', event_id: 'e2', tag_id: 'borrada' },
    ])
    expect(m.get('e1')!.map((t) => t.name)).toEqual(['Boda', 'Cóctel'])
    expect(m.get('e2')).toBeUndefined()
  })
  it('calcula qué etiquetas añadir y quitar', () => {
    const d = tagDiff(
      [
        { id: 'l1', event_id: 'e', tag_id: 'a' },
        { id: 'l2', event_id: 'e', tag_id: 'b' },
      ],
      ['b', 'c'],
    )
    expect(d).toEqual({ add: ['c'], remove: ['l1'] })
  })
})

describe('repertorio', () => {
  it('ordena por momento de la boda y por posición', () => {
    const g = setlist([song('a', 'baile', 0), song('b', 'entrada', 1), song('c', 'entrada', 0), song('d', 'entrada', 0, 'otro')], 'e1')
    expect(g.map((x) => x.moment)).toEqual(['entrada', 'baile'])
    expect(g[0].items.map((x) => x.id)).toEqual(['c', 'b'])
  })
  it('sube y baja canciones cambiando solo las posiciones necesarias', () => {
    const items = [song('a', 'entrada', 0), song('b', 'entrada', 1), song('c', 'entrada', 2)]
    expect(moveSong(items, 'c', -1)).toEqual([
      { id: 'c', position: 1 },
      { id: 'b', position: 2 },
    ])
    expect(moveSong(items, 'a', -1)).toEqual([])
    expect(nextPosition(items)).toBe(3)
    expect(nextPosition([])).toBe(0)
  })
})

describe('calendario', () => {
  it('empieza las semanas en lunes', () => {
    // 1 de noviembre de 2026 es domingo
    const w = monthGrid(2026, 10)
    expect(w[0].slice(0, 6).every((d) => d === null)).toBe(true)
    expect(w[0][6]).toBe('2026-11-01')
    expect(w.flat().filter(Boolean)).toHaveLength(30)
    expect(w.every((x) => x.length === 7)).toBe(true)
  })
})
