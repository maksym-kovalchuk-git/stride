import { NextResponse } from 'next/server'

import { logAuthEvent } from '@/shared/lib/audit/logAuthEvent'
import { safeRedirectPath } from '@/shared/lib/safeRedirect'
import { createClient } from '@/shared/lib/supabase/server'

// Повернення з OAuth: обмін коду на сесію (cookies) і запис у журнал.
// Невдалий обмін (прострочений чи повторний код) — назад на /login, а не мовчки на головну

// Провайдер передає кнопка входу в адресі повернення (?provider=google). Значення з адреси
// може підробити будь-хто, тож лише зі списку; решта — 'unknown'. Так майбутні посилання
// з листів (підтвердження, скидання пароля) через цей колбек не запишуться як Google
const KNOWN_PROVIDERS = ['google'] as const

// Перший вхід через OAuth — це реєстрація: Supabase щойно створив користувача,
// і час створення майже збігається з часом входу
const FIRST_SIGN_IN_TOLERANCE_MS = 10_000

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')

  if (!code) {
    return NextResponse.redirect(`${origin}/login`)
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) {
    console.error('auth callback: code exchange failed', error)
    return NextResponse.redirect(`${origin}/login`)
  }

  const providerParam = searchParams.get('provider')
  const provider = KNOWN_PROVIDERS.find((known) => known === providerParam) ?? 'unknown'

  const { user } = data
  const createdAt = Date.parse(user.created_at)
  const signedInAt = user.last_sign_in_at ? Date.parse(user.last_sign_in_at) : NaN
  const isFirstSignIn = Math.abs(signedInAt - createdAt) < FIRST_SIGN_IN_TOLERANCE_MS

  await logAuthEvent({ action: isFirstSignIn ? 'signup' : 'login', userId: user.id, changes: { provider } })
  // next передала кнопка входу; з адреси його може підставити будь-хто — лише внутрішній шлях
  return NextResponse.redirect(`${origin}${safeRedirectPath(searchParams.get('next'))}`)
}
