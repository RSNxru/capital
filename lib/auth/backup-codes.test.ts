import { test, expect } from 'vitest'
import { generateBackupCodeList, hashBackupCode, normalizeBackupCode } from './backup-codes'

test('genera 10 codigos unicos con formato XXXX-XXXX-XXXX', () => {
  const codes = generateBackupCodeList()
  expect(codes).toHaveLength(10)
  expect(new Set(codes).size).toBe(10)
  for (const c of codes) expect(c).toMatch(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/)
})

test('hash es SHA-256 hex, determinista y no contiene el texto plano', () => {
  const c = 'ABCD-EFGH-JKMN'
  const h = hashBackupCode(c)
  expect(h).toMatch(/^[0-9a-f]{64}$/)
  expect(hashBackupCode(c)).toBe(h)
  expect(h).not.toContain('ABCD')
})

test('normaliza mayusculas, guiones y espacios', () => {
  expect(normalizeBackupCode(' abcd-efgh jkmn ')).toBe('ABCDEFGHJKMN')
  expect(hashBackupCode('abcd efgh jkmn')).toBe(hashBackupCode('ABCD-EFGH-JKMN'))
})
