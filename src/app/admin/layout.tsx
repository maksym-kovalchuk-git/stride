import Link from 'next/link'
import { notFound } from 'next/navigation'

import { createClient } from '@/shared/lib/supabase/server'

// Перша лінія захисту адмінки. proxy.ts пускає сюди будь-кого залогіненого, тож роль
// перевіряємо тут, на сервері; друга лінія — RLS (is_admin() у політиках).
// Не-адміну — 404, а не 403: 403 підтвердив би, що сторінка існує.
// notFound() кидає виняток, тож поза try/catch і до будь-якого стрімінгу — не додавай
// loading.tsx на рівні /admin чи вище, інакше статус лишиться 200.
// Layout не перевиконується при навігації між дочірніми сторінками, тож дані на сторінках
// однаково мають читатися під RLS, а не service-role ключем
export default async function AdminLayout({ children }: LayoutProps<'/admin'>) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) notFound()

  // Свій рядок profiles дозволяє прочитати політика "Users can view own profile"
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()

  if (error) {
    // Збій бази — не «немає доступу»: показуємо помилку, а не ховаємо її за 404
    console.error('admin layout: failed to read profile role', error)
    throw new Error('Failed to verify admin role')
  }
  if (profile?.role !== 'admin') notFound()

  return (
    <div style={{ display: 'flex', gap: 24, padding: 24 }}>
      <nav style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 160 }}>
        <Link href="/admin/orders">Замовлення</Link>
        <Link href="/admin/products">Товари</Link>
      </nav>
      {/* section, а не main, тому що кореневий layout уже обгортає сторінку в <main> */}
      <section style={{ flex: 1 }}>{children}</section>
    </div>
  )
}
