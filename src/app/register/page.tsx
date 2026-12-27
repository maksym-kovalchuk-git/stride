import { SignUpForm } from '@/features/auth-by-email/ui/SignUpForm'

// Реєстрація — серверною дією signUp: подія потрапляє в audit_log
export default function RegisterPage() {
  return (
    <div style={{ maxWidth: 400, margin: '60px auto', padding: 20 }}>
      <h1>Реєстрація</h1>
      <SignUpForm />
    </div>
  )
}
