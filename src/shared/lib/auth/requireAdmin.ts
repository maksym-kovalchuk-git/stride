import 'server-only'

import { cache } from 'react'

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
// Друга лінія лишається в базі — RLS (is_admin()) і перевірки в security definer функціях.
// cache з React: у межах одного запиту layout і функції сторінки (getProductVariants тощо)
// ділять один результат, а не роблять кожен getUser() і запит профілю. Між запитами й
// користувачами нічого не зберігається; кожна серверна дія — окремий запит
export const requireAdmin = cache(async (): Promise<AdminContext | null> => {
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
})
