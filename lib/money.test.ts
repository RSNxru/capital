import { describe, test, expect } from 'vitest'
import { formatCLP, parseCLP } from './money'

describe('money', () => {
  test('formatCLP formatea pesos enteros en es-CL', () => {
    expect(formatCLP(1234567)).toBe('$1.234.567')
    expect(formatCLP(0)).toBe('$0')
  })
  test('parseCLP invierte el formato y rechaza decimales', () => {
    expect(parseCLP('$1.234.567')).toBe(1234567)
    expect(() => parseCLP('$1.234,50')).toThrow()
  })
})

describe('money edge cases', () => {
  test('negativos y rechazo de no enteros', () => {
    expect(parseCLP(formatCLP(-1500))).toBe(-1500)
    expect(parseCLP('-$1.500')).toBe(-1500)
    expect(parseCLP('1500')).toBe(1500)
    expect(() => formatCLP(10.5)).toThrow()
    expect(() => parseCLP('abc')).toThrow()
  })
  test('NaN, separadores malos y cero negativo', () => {
    expect(() => formatCLP(NaN)).toThrow()
    expect(() => formatCLP(Number.MAX_SAFE_INTEGER + 2)).toThrow()
    expect(() => parseCLP('1.234.5')).toThrow()
    expect(() => parseCLP('99999999999999999999')).toThrow()
    expect(Object.is(parseCLP('-0'), 0)).toBe(true)
  })
})
