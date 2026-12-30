'use client'

import { startTransition, useActionState, type SubmitEvent } from 'react'

import { PHONE_PLACEHOLDER } from '@/shared/lib/phone'

import { updateProfile } from '../api/updateProfile'
import { FULL_NAME_MAX, type ProfileActionState } from '../model/profileForm'

const initialState: ProfileActionState = { kind: 'idle' }

const label = { display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 12 } as const

type Props = {
  fullName: string | null
  phone: string | null
}

// Ім'я й телефон. Поля некеровані з defaultValue: після збереження в них уже те, що збережено
export function ProfileForm({ fullName, phone }: Props) {
  const [state, formAction, pending] = useActionState(updateProfile, initialState)

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    // Не <form action>: при помилці React скинув би поля, і введене довелося б набирати знову
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    startTransition(() => formAction(formData))
  }

  return (
    <form onSubmit={handleSubmit} style={{ maxWidth: 360 }}>
      <label style={label}>
        Ім&apos;я
        <input
          name="fullName"
          defaultValue={fullName ?? ''}
          maxLength={FULL_NAME_MAX}
          autoComplete="name"
          required
          disabled={pending}
        />
      </label>
      <label style={label}>
        Телефон (необов&apos;язково)
        <input
          name="phone"
          type="tel"
          defaultValue={phone ?? ''}
          placeholder={PHONE_PLACEHOLDER}
          autoComplete="tel"
          disabled={pending}
        />
      </label>
      <button type="submit" disabled={pending}>
        Зберегти
      </button>
      <p aria-live="polite" style={{ minHeight: '1.5em' }}>
        {pending && 'Зберігаємо…'}
        {!pending && state.kind === 'error' && <span style={{ color: '#c00' }}>{state.message}</span>}
        {!pending && state.kind === 'ok' && 'Збережено'}
      </p>
    </form>
  )
}
