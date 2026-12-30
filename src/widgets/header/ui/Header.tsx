import Link from 'next/link'

import { CartCounter } from '@/entities/cart/ui/CartCounter'
import { SignOutButton } from '@/features/auth-by-email/ui/SignOutButton'
import { getViewer } from '@/shared/lib/auth/getViewer'

export async function Header() {
  const viewer = await getViewer()

  return (
    <header>
      <div className="flex gap-4 items-center">
        <Link href="/">Stride</Link>

        <Link href="/catalog">Каталог</Link>

        <CartCounter />

        {viewer ? (
          <>
            <Link href="/account">Кабінет</Link>
            {viewer.isAdmin && <Link href="/admin">Адмін-панель</Link>}
            <SignOutButton />
          </>
        ) : (
          <Link href="/login">Увійти</Link>
        )}
      </div>
    </header>
  )
}
