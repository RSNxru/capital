import { describe, expect, it } from 'vitest'
import { dark, light, palette, radii, themes } from './tokens'

describe('design tokens', () => {
  it('exposes the key café hex values', () => {
    expect(palette.marfil).toBe('#F2ECE2')
    expect(palette.arena).toBe('#F7F2EA')
    expect(palette.crema).toBe('#FDFBF7')
    expect(palette.espresso).toBe('#221913')
    expect(palette.cafe).toBe('#33251B')
    expect(palette.cafeSoft).toBe('#897A68')
    expect(palette.hairline).toBe('#E6DDD0')
    expect(palette.ember).toBe('#C22A1C')
  })

  it('light and dark differ for background and text', () => {
    expect(light.canvas).not.toBe(dark.canvas)
    expect(light.paper).not.toBe(dark.paper)
    expect(light.ink).not.toBe(dark.ink)
    expect(light.mid).not.toBe(dark.mid)
  })

  it('light maps to the café mapping, dark uses espresso canvas', () => {
    expect(light.canvas).toBe(palette.marfil)
    expect(light.ink).toBe(palette.espresso)
    expect(dark.canvas).toBe(palette.espresso)
    expect(dark.ink).toBe(palette.marfil)
    expect(Object.keys(themes)).toEqual(['light', 'dark'])
  })

  it('uses the 18/24/10/6 radius scale', () => {
    expect(radii).toEqual({ interactive: 18, container: 24, nested: 10, small: 6 })
  })
})
