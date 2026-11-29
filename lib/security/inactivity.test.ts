import { test, expect } from 'vitest'
import { isInactive, INACTIVITY_MS } from './inactivity'

test('sin marca no expira; dentro de 15 min no; pasado el límite sí', () => {
  expect(isInactive(undefined, 1e12)).toBe(false)
  expect(isInactive(String(1e12 - INACTIVITY_MS), 1e12)).toBe(false)
  expect(isInactive(String(1e12 - INACTIVITY_MS - 1), 1e12)).toBe(true)
})
test('marca corrupta falla cerrado', () => {
  expect(isInactive('abc', 1e12)).toBe(true)
})
