import Link from 'next/link'
import { notFound } from 'next/navigation'

import { requireAdmin } from '@/shared/lib/auth/requireAdmin'

// Перша лінія захисту адмінки. proxy.ts пускає сюди будь-кого залогіненого, тож роль
// перевіряємо тут, на сервері; друга лінія — RLS (is_admin() у політиках).
// Не-адміну — 404, а не 403: 403 підтвердив би, що сторінка існує.
// notFound() кидає виняток, тож поза try/catch і до будь-якого стрімінгу — не додавай
// loading.tsx на рівні /admin чи вище, інакше статус лишиться 200.
// Layout не перевиконується при навігації між дочірніми сторінками, тож дані на сторінках
// однаково мають читатися під RLS, а не service-role ключем
export default async function AdminLayout({ children }: LayoutProps<'/admin'>) {
  // Збій бази requireAdmin кидає винятком — це помилка сторінки, а не 404
  const admin = await requireAdmin()
  if (!admin) notFound()

  return (
    <div style={{ display: 'flex', gap: 24, padding: 24 }}>
      <nav style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 160 }}>
        <Link href="/admin/orders">Замовлення</Link>
        <Link href="/admin/products">Товари</Link>
        <Link href="/admin/catalog">Довідники</Link>
        <Link href="/admin/logs">Журнал</Link>
      </nav>
      {/* section, а не main, тому що кореневий layout уже обгортає сторінку в <main> */}
      <section style={{ flex: 1 }}>{children}</section>
    </div>
  )
}
