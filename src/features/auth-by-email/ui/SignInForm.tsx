'use client'

import { startTransition, useActionState, type SubmitEvent } from 'react'

import { signIn } from '../api/authActions'
import type { AuthActionState } from '../model/authForm'
import { GoogleSignInButton } from './GoogleSignInButton'

const initialState: AuthActionState = { kind: 'idle' }

type Props = {
  // Куди повернути після входу; уже перевірений сторінкою, signIn перевіряє ще раз
  next: string
}

// Не <form action>: при помилці React скинув би поля, і email довелося б вводити знову
export function SignInForm({ next }: Props) {
  const [state, formAction, pending] = useActionState(signIn, initialState)

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    startTransition(() => formAction(formData))
  }

  return (
    <form onSubmit={handleSubmit}>
      <input type="hidden" name="next" value={next} />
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
          autoComplete="current-password"
          required
          disabled={pending}
          style={{ width: '100%', padding: 8 }}
        />
      </div>
      <p aria-live="polite" style={{ color: 'red', minHeight: '1.5em' }}>
        {state.kind === 'error' && state.message}
      </p>
      <button type="submit" disabled={pending} style={{ width: '100%', padding: 10 }}>
        {pending ? 'Вхід...' : 'Увійти'}
      </button>
      <GoogleSignInButton next={next} />
    </form>
  )
}
