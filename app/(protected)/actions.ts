'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/db/client'
import { ACTIVITY_COOKIE } from '@/lib/security/inactivity'

export async function logoutAction(): Promise<void> {
  const supabase = await createServerClient()
  await supabase.auth.signOut()
  const store = await cookies()
  store.delete(ACTIVITY_COOKIE)
  redirect('/login')
}
