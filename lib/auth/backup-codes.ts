import { createHash, randomInt } from 'node:crypto'

// Alfabeto sin caracteres ambiguos (sin 0/O/1/I/L): 31 simbolos.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export const BACKUP_CODE_COUNT = 10
const GROUPS = 3
const GROUP_LEN = 4 // 12 simbolos = ~59 bits de entropia

/** Genera un codigo aleatorio (CSPRNG, sin sesgo de modulo) con formato XXXX-XXXX-XXXX. */
export function generateBackupCode(): string {
  const groups: string[] = []
  for (let g = 0; g < GROUPS; g++) {
    let s = ''
    for (let i = 0; i < GROUP_LEN; i++) s += ALPHABET[randomInt(ALPHABET.length)]
    groups.push(s)
  }
  return groups.join('-')
}

export function generateBackupCodeList(n: number = BACKUP_CODE_COUNT): string[] {
  const set = new Set<string>()
  while (set.size < n) set.add(generateBackupCode())
  return [...set]
}

/** Normaliza lo que teclea el usuario: mayusculas, sin guiones ni espacios. */
export function normalizeBackupCode(code: string): string {
  return code.replace(/[\s-]/g, '').toUpperCase()
}

/** SHA-256 hex del codigo normalizado. */
export function hashBackupCode(code: string): string {
  return createHash('sha256').update(normalizeBackupCode(code)).digest('hex')
}
