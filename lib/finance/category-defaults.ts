// Categorías sugeridas es-CL (configuración, no datos financieros). Constante pura: segura para cliente.
export type CategoryKind = 'income' | 'expense'
export const CATEGORY_KINDS = ['income', 'expense'] as const satisfies readonly CategoryKind[]
export const CATEGORY_KIND_LABELS: Record<CategoryKind, string> = { income: 'Ingreso', expense: 'Gasto' }

export const DEFAULT_CATEGORIES: ReadonlyArray<{ name: string; kind: CategoryKind }> = [
  { name: 'Sueldo', kind: 'income' },
  { name: 'Honorarios', kind: 'income' },
  { name: 'Inversiones', kind: 'income' },
  { name: 'Otros ingresos', kind: 'income' },
  { name: 'Arriendo/Dividendo', kind: 'expense' },
  { name: 'Alimentación', kind: 'expense' },
  { name: 'Transporte', kind: 'expense' },
  { name: 'Servicios básicos', kind: 'expense' },
  { name: 'Salud', kind: 'expense' },
  { name: 'Educación', kind: 'expense' },
  { name: 'Ocio', kind: 'expense' },
  { name: 'Suscripciones', kind: 'expense' },
  { name: 'Otros gastos', kind: 'expense' },
]
