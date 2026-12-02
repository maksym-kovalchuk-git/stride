import 'server-only'

import { createClient } from '@/shared/lib/supabase/server'

type ServerClient = Awaited<ReturnType<typeof createClient>>

export type AdminContext = {
  supabase: ServerClient
  userId: string
}

// Перевірка ролі адміна на сервері: admin/layout.tsx і серверні дії адмінки.
// null — не залогінений або не адмін; що з цим робити, вирішує той, хто викликав
// (layout → notFound(), дія → текст помилки). Збій бази — виняток, а не null: інакше збій
// виглядав би як «немає доступу».
// Це зручна перша лінія: дає зрозумілу помилку замість мовчазного «0 рядків» від RLS.
// Друга лінія лишається в базі — RLS (is_admin()) і перевірки в security definer функціях
export async function requireAdmin(): Promise<AdminContext | null> {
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
    console.error('requireAdmin: failed to read profile role', error)
    throw new Error('Failed to verify admin role')
  }

  return profile?.role === 'admin' ? { supabase, userId: user.id } : null
}
