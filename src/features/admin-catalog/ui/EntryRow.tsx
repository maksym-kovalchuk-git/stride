'use client'

import { startTransition, useActionState, type SubmitEvent } from 'react'

import { updateDictionaryEntry } from '../api/dictionaryActions'
import {
  HEX_LENGTH,
  NAME_MAX,
  type DictionaryActionState,
  type DictionaryEntry,
  type DictionaryKind,
} from '../model/dictionaryForm'

const initialState: DictionaryActionState = { kind: 'idle' }

// Один запис: назва (і hex у кольору) редагуються, slug — лише показується.
// Поля некеровані з defaultValue: після збереження в них уже те, що збережено
export function EntryRow({ kind, entry }: { kind: DictionaryKind; entry: DictionaryEntry }) {
  const [state, formAction, pending] = useActionState(updateDictionaryEntry, initialState)

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    startTransition(() => formAction(formData))
  }

  return (
    <form
      onSubmit={handleSubmit}
      style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: '4px 0', borderTop: '1px solid #eee' }}
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={entry.id} />
      {kind === 'colors' && (
        <span
          aria-hidden
          title={entry.hex ?? 'hex не задано'}
          style={{
            width: 16,
            height: 16,
            borderRadius: '50%',
            border: '1px solid #ccc',
            // Без hex — штрихований кружечок: видно, що колір ще не заданий
            background: entry.hex ?? 'repeating-linear-gradient(45deg, #fff 0 3px, #ddd 3px 6px)',
          }}
        />
      )}
      <input
        name="name"
        defaultValue={entry.name}
        aria-label="Назва"
        maxLength={NAME_MAX[kind]}
        disabled={pending}
      />
      {kind === 'colors' && (
        <input
          name="hex"
          defaultValue={entry.hex ?? ''}
          aria-label="Hex"
          placeholder="#1a2b3c"
          maxLength={HEX_LENGTH}
          size={9}
          disabled={pending}
        />
      )}
      <code style={{ color: '#666' }}>{entry.slug}</code>
      <button type="submit" disabled={pending}>
        Зберегти
      </button>
      <span aria-live="polite">
        {pending && 'Зберігаємо…'}
        {!pending && state.kind === 'error' && <span style={{ color: '#c00' }}>{state.message}</span>}
        {!pending && state.kind === 'ok' && 'Збережено'}
      </span>
    </form>
  )
}
