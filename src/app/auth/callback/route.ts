import { NextResponse } from 'next/server'

import { logAuthEvent } from '@/shared/lib/audit/logAuthEvent'
import { createClient } from '@/shared/lib/supabase/server'

// Повернення з Google: обмін коду на сесію (cookies) і запис login у журнал.
// Невдалий обмін (прострочений чи повторний код) — назад на /login, а не мовчки на головну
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

  await logAuthEvent({ action: 'login', userId: data.user.id, changes: { provider: 'google' } })
  return NextResponse.redirect(`${origin}/`)
}
