import 'server-only'
import { z } from 'zod'

// SERVER-ONLY: contiene SUPABASE_SERVICE_ROLE_KEY (secreto). No importar desde Client Components.
const schema = z.object({
  SUPABASE_URL: z.string().min(1).url(),
  SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  // Clave HMAC dedicada de la cookie de actividad (rotable de forma independiente).
  ACTIVITY_COOKIE_SECRET: z.string().min(1),
  OWNER_EMAIL: z.string().min(1).email(),
})

export type Env = z.infer<typeof schema>

export function parseEnv(raw: Record<string, string | undefined>): Env {
  const result = schema.safeParse(raw)
  if (!result.success) {
    const vars = [...new Set(result.error.issues.map((i) => String(i.path[0])))].join(', ')
    throw new Error(`Variables de entorno inválidas o ausentes: ${vars}`)
  }
  return result.data
}

export const env = parseEnv(process.env)
