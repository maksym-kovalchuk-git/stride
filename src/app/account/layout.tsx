import Link from 'next/link'
import { redirect } from 'next/navigation'

import { getViewer } from '@/shared/lib/auth/getViewer'

// Кабінет покупця. Гостя веде на вхід ще proxy.ts — з next на ту саму адресу;
// тут друга лінія, якщо proxy його пропустить. Layout не знає поточної адреси, тож next=/account.
// Дані на сторінках однаково читаються під RLS: layout не перевиконується при навігації
// між дочірніми сторінками
export default async function AccountLayout({ children }: LayoutProps<'/account'>) {
  const viewer = await getViewer()
  if (!viewer) redirect('/login?next=/account')

  return (
    <div style={{ display: 'flex', gap: 24, padding: 24 }}>
      <nav style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 160 }}>
        <Link href="/account">Профіль</Link>
        <Link href="/account/orders">Мої замовлення</Link>
      </nav>
      {/* section, а не main, тому що кореневий layout уже обгортає сторінку в <main> */}
      <section style={{ flex: 1 }}>{children}</section>
    </div>
  )
}
