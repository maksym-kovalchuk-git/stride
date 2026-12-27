import { SignInForm } from '@/features/auth-by-email/ui/SignInForm'

// Вхід — серверною дією signIn: кожна спроба потрапляє в audit_log
export default function LoginPage() {
  return (
    <div style={{ maxWidth: 400, margin: '60px auto', padding: 20 }}>
      <h1>Вхід</h1>
      <SignInForm />
    </div>
  )
}
