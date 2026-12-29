import { SignInForm } from '@/features/auth-by-email/ui/SignInForm'
import { safeRedirectPath } from '@/shared/lib/safeRedirect'

// Вхід — серверною дією signIn: кожна спроба потрапляє в audit_log.
// next — куди повернути після входу (кабінет, адмінка). Чужу адресу safeRedirectPath відкине
// тут і ще раз у signIn та колбеку Google: значення з форми теж може підробити будь-хто
export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const { next } = await searchParams
  return (
    <div style={{ maxWidth: 400, margin: '60px auto', padding: 20 }}>
      <h1>Вхід</h1>
      <SignInForm next={safeRedirectPath(next)} />
    </div>
  )
}
