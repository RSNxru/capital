// Money is always whole pesos (integers). Never floats.
const clp = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0,
})

export function formatCLP(amountInteger: number): string {
  if (!Number.isSafeInteger(amountInteger)) {
    throw new Error(`formatCLP espera un entero seguro, recibió ${amountInteger}`)
  }
  // Strip NBSP that Intl may insert
  return clp.format(amountInteger).replace(/ /g, '')
}

export function parseCLP(input: string): number {
  const s = input.trim().replace(/\s/g, '')
  if (s.includes(',')) throw new Error(`parseCLP: decimales no permitidos: ${input}`)
  const m = /^(-)?\$?(-)?(\d{1,3}(?:\.\d{3})+|\d+)$/.exec(s)
  if (!m) throw new Error(`parseCLP: formato inválido: ${input}`)
  const n = Number(m[3].replace(/\./g, ''))
  if (!Number.isSafeInteger(n)) throw new Error(`parseCLP: fuera de rango: ${input}`)
  return (m[1] || m[2]) && n !== 0 ? -n : n
}
