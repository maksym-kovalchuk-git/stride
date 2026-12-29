'use client'

import { useState } from 'react'

import { createClient } from '@/shared/lib/supabase/client'

// Вхід через Google лишається клієнтським: браузер іде на сторінку Google, а повертається
// в /auth/callback — там сервер обмінює код на сесію й пише login у журнал
type Props = {
  // Куди повернути після входу — колбек перевірить його ще раз через safeRedirectPath.
  // Реєстрація next не передає — на головну, як і раніше
  next?: string
}

export function GoogleSignInButton({ next = '/' }: Props) {
  const [error, setError] = useState<string | null>(null)

  async function handleClick() {
    setError(null)
    // provider — для журналу: колбек звіряє його зі списком дозволених
    const callback = new URL('/auth/callback', window.location.origin)
    callback.searchParams.set('provider', 'google')
    callback.searchParams.set('next', next)
    const { error } = await createClient().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: callback.toString() },
    })
    if (error) {
      console.error('GoogleSignInButton: OAuth start failed', error)
      setError('Не вдалося відкрити вхід через Google. Спробуйте ще раз.')
    }
  }

  return (
    <>
      <button onClick={handleClick} type="button" style={{ width: '100%', padding: 10, marginTop: 12 }}>
        Увійти через Google
      </button>
      {error && <p style={{ color: 'red' }}>{error}</p>}
    </>
  )
}
