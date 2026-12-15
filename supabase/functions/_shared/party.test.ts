import { describe, expect, it } from 'vitest'
import { cleanName, eliminate } from './party'

describe('eliminate', () => {
  const v = (player_id: string, position: number, answer: string) => ({ player_id, position, answer })
  it('a wrong or missing answer puts you out; the rest stay', () => {
    const { alive, outAt } = eliminate(['a', 'b', 'c'], [v('a', 0, 'ai'), v('b', 0, 'real')], ['ai'], 1)
    expect([...alive]).toEqual(['a'])
    expect(outAt.get('b')).toBe(0)
    expect(outAt.get('c')).toBe(0) // no answer counts as out
  })
  it('if everyone still standing misses, they all stay in', () => {
    const votes = [v('a', 0, 'ai'), v('b', 0, 'ai'), v('a', 1, 'real'), v('b', 1, 'real')]
    expect([...eliminate(['a', 'b'], votes, ['ai', 'ai'], 2).alive]).toEqual(['a', 'b'])
  })
  it('only revealed items count', () => {
    expect(eliminate(['a'], [], ['ai', 'ai'], 0).alive.size).toBe(1)
  })
})

describe('cleanName', () => {
  it('trims, limits to 20 characters and drops rude or empty names', () => {
    expect(cleanName('  Grandma   Jo  ')).toBe('Grandma Jo')
    expect(cleanName('x'.repeat(30))).toHaveLength(20)
    expect(cleanName('   ')).toBeNull()
    expect(cleanName('S.h.i.t head')).toBeNull()
    expect(cleanName(undefined)).toBeNull()
  })
})
