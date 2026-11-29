import { test, expect } from 'vitest'
import { createRateLimiter } from './rate-limit'

test('permite hasta el límite y luego bloquea con retryAfter', () => {
  const rl = createRateLimiter(3, 60_000)
  expect([1, 2, 3].map(() => rl('ip:/login', 0).ok)).toEqual([true, true, true])
  const blocked = rl('ip:/login', 1000)
  expect(blocked.ok).toBe(false)
  expect(blocked.retryAfterSec).toBe(59)
})
test('claves independientes y la ventana se reinicia', () => {
  const rl = createRateLimiter(1, 1000)
  expect(rl('a', 0).ok).toBe(true)
  expect(rl('a', 10).ok).toBe(false)
  expect(rl('b', 10).ok).toBe(true)
  expect(rl('a', 1001).ok).toBe(true)
})
