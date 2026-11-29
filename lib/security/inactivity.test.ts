import { vi, test, expect } from 'vitest'

vi.mock('server-only', () => ({}))
import { isInactive, signActivity, INACTIVITY_MS, activitySecret } from './inactivity'

const secret = activitySecret('service-key')
const NOW = 1e12

test('secreto ausente o vacío no produce firmante (falla cerrado)', () => {
  expect(() => activitySecret(undefined)).toThrow()
  expect(() => activitySecret('')).toThrow()
  expect(() => activitySecret('   ')).toThrow()
})
test('cookie ausente => expirada (falla cerrado)', () => {
  expect(isInactive(undefined, secret, NOW)).toBe(true)
  expect(isInactive('', secret, NOW)).toBe(true)
})
test('firma alterada, sin firma o firmada con otra clave => expirada', () => {
  const good = signActivity(NOW, secret)
  const [ts] = good.split('.')
  expect(isInactive(`${ts}.AAAA`, secret, NOW)).toBe(true)
  expect(isInactive(ts, secret, NOW)).toBe(true)
  expect(isInactive(signActivity(NOW, activitySecret('otra')), secret, NOW)).toBe(true)
  // timestamp reescrito conservando la firma vieja
  expect(isInactive(`${NOW + 1}.${good.split('.')[1]}`, secret, NOW)).toBe(true)
})
test('cookie fresca (<15 min) permite; pasado el límite expira', () => {
  expect(isInactive(signActivity(NOW - INACTIVITY_MS, secret), secret, NOW)).toBe(false)
  expect(isInactive(signActivity(NOW - INACTIVITY_MS - 1, secret), secret, NOW)).toBe(true)
  expect(isInactive(signActivity(NOW, secret), secret, NOW)).toBe(false)
})
