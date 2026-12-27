'use client'

import { startTransition, useActionState, useEffect, useRef, type SubmitEvent } from 'react'

import { slugify } from '@/shared/lib/slug'

import { createDictionaryEntry } from '../api/dictionaryActions'
import {
  HEX_LENGTH,
  NAME_MAX,
  SLUG_MAX,
  type DictionaryActionState,
  type DictionaryKind,
} from '../model/dictionaryForm'

const initialState: DictionaryActionState = { kind: 'idle' }

const label = { display: 'flex', flexDirection: 'column', gap: 4 } as const

// Новий запис довідника. Slug підставляється з назви, поки адмін не змінив його вручну.
// Поля некеровані: після успіху форма очищається через reset(), без setState в ефекті
export function AddEntryForm({ kind }: { kind: DictionaryKind }) {
  const [state, formAction, pending] = useActionState(createDictionaryEntry, initialState)
  const formRef = useRef<HTMLFormElement>(null)
  const slugRef = useRef<HTMLInputElement>(null)
  // Адмін сам редагував slug — назва його більше не перезаписує
  const slugTouched = useRef(false)

  useEffect(() => {
    if (state.kind === 'ok') {
      formRef.current?.reset()
      slugTouched.current = false
    }
  }, [state])

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    // Не <form action>: при помилці введене лишається
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    startTransition(() => formAction(formData))
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'end' }}>
      <input type="hidden" name="kind" value={kind} />
      <label style={label}>
        Назва
        <input
          name="name"
          maxLength={NAME_MAX[kind]}
          disabled={pending}
          onChange={(event) => {
            if (!slugTouched.current && slugRef.current) {
              slugRef.current.value = slugify(event.target.value, SLUG_MAX)
            }
          }}
        />
      </label>
      <label style={label}>
        Slug (для адреси, потім не змінюється)
        <input
          ref={slugRef}
          name="slug"
          maxLength={SLUG_MAX}
          disabled={pending}
          onChange={(event) => {
            // Стерли поле повністю — знову підставляємо з назви
            slugTouched.current = event.target.value !== ''
          }}
        />
      </label>
      {kind === 'colors' && (
        <label style={label}>
          Hex (необов&apos;язково)
          <input name="hex" placeholder="#1a2b3c" maxLength={HEX_LENGTH} size={9} disabled={pending} />
        </label>
      )}
      <button type="submit" disabled={pending}>
        Додати
      </button>

      <p aria-live="polite" style={{ flexBasis: '100%', minHeight: '1.5em', margin: 0 }}>
        {pending && 'Зберігаємо…'}
        {!pending && state.kind === 'error' && <span style={{ color: '#c00' }}>{state.message}</span>}
        {!pending && state.kind === 'ok' && 'Додано'}
      </p>
    </form>
  )
}
