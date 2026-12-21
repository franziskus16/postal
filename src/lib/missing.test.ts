import { describe, expect, it } from 'vitest'
import { osmUrl, yearsSince } from './missing'

describe('missing', () => {
  it('osmUrl', () => {
    expect(osmUrl('n191953582')).toBe('https://www.openstreetmap.org/node/191953582')
    expect(osmUrl('x1')).toBeUndefined()
  })
  it('yearsSince', () => {
    expect(Math.floor(yearsSince('2014-03', new Date(2026, 10, 26))!)).toBe(12)
    expect(yearsSince(undefined)).toBeUndefined()
  })
})
