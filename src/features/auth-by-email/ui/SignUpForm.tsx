'use client'

import { startTransition, useActionState, type SubmitEvent } from 'react'

import { signUp } from '../api/authActions'
import { PASSWORD_MIN, type AuthActionState } from '../model/authForm'
import { GoogleSignInButton } from './GoogleSignInButton'

const initialState: AuthActionState = { kind: 'idle' }

export function SignUpForm() {
  const [state, formAction, pending] = useActionState(signUp, initialState)

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    startTransition(() => formAction(formData))
  }

  // Реєстрація пройшла, чекаємо підтвердження email — форма більше не потрібна
  if (state.kind === 'info') {
    return <p aria-live="polite">{state.message}</p>
  }

  return (
    <form onSubmit={handleSubmit}>
      <div style={{ marginBottom: 12 }}>
        <input
          type="text"
          name="fullName"
          placeholder="Ім'я"
          autoComplete="name"
          maxLength={100}
          required
          disabled={pending}
          style={{ width: '100%', padding: 8 }}
        />
      </div>
      <div style={{ marginBottom: 12 }}>
        <input
          type="email"
          name="email"
          placeholder="Email"
          autoComplete="email"
          required
          disabled={pending}
          style={{ width: '100%', padding: 8 }}
        />
      </div>
      <div style={{ marginBottom: 12 }}>
        <input
          type="password"
          name="password"
          placeholder="Пароль"
          autoComplete="new-password"
          required
          minLength={PASSWORD_MIN}
          disabled={pending}
          style={{ width: '100%', padding: 8 }}
        />
      </div>
      <p aria-live="polite" style={{ color: 'red', minHeight: '1.5em' }}>
        {state.kind === 'error' && state.message}
      </p>
      <button type="submit" disabled={pending} style={{ width: '100%', padding: 10 }}>
        {pending ? 'Реєстрація...' : 'Зареєструватись'}
      </button>
      <GoogleSignInButton />
    </form>
  )
}
