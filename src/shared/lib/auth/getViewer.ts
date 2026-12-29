import 'server-only'

import { cache } from 'react'

import { createClient } from '@/shared/lib/supabase/server'

export type Viewer = {
  userId: string
  email: string | null
  isAdmin: boolean
}

// Хто відкрив сторінку: для шапки («Кабінет», «Адмін») і кабінету (гість → вхід).
// null — гість. cache: шапка й layout кабінету в одному запиті питають Supabase один раз.
// isAdmin тут — лише щоб показати посилання; доступ до адмінки перевіряє requireAdmin і RLS
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  // Свій рядок profiles дозволяє прочитати політика "Users can view own profile"
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()
  if (error) {
    // Без ролі шапка просто не покаже «Адмін» — сторінку через це не ламаємо
    console.error('getViewer: failed to read profile role', error)
  }

  return { userId: user.id, email: user.email ?? null, isAdmin: profile?.role === 'admin' }
})
