'use client'

import { startTransition, useActionState, useState, useTransition, type SubmitEvent } from 'react'

import { deleteDictionaryEntry, updateDictionaryEntry } from '../api/dictionaryActions'
import {
  DICTIONARY_ENTRY_LABELS,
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
  const [deleting, startDelete] = useTransition()
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const busy = pending || deleting

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setDeleteError(null)
    const formData = new FormData(event.currentTarget)
    startTransition(() => formAction(formData))
  }

  // Чи використовується запис, заздалегідь не перевіряємо: відповість зовнішній ключ.
  // Успіх — рядок зникне після revalidatePath у дії
  function handleDelete() {
    if (!window.confirm(`Видалити ${DICTIONARY_ENTRY_LABELS[kind]} «${entry.name}»?`)) return
    setDeleteError(null)
    startDelete(async () => {
      try {
        const result = await deleteDictionaryEntry(kind, entry.id)
        if (result.kind === 'error') setDeleteError(result.message)
      } catch (caught) {
        console.error('EntryRow: delete failed', caught)
        setDeleteError('Не вдалося видалити. Спробуйте ще раз.')
      }
    })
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
        disabled={busy}
      />
      {kind === 'colors' && (
        <input
          name="hex"
          defaultValue={entry.hex ?? ''}
          aria-label="Hex"
          placeholder="#1a2b3c"
          maxLength={HEX_LENGTH}
          size={9}
          disabled={busy}
        />
      )}
      <code style={{ color: '#666' }}>{entry.slug}</code>
      <button type="submit" disabled={busy}>
        Зберегти
      </button>
      <button type="button" onClick={handleDelete} disabled={busy}>
        Видалити
      </button>
      {/* Одне повідомлення на рядок: остання дія — видалення (його помилка) або збереження */}
      <span aria-live="polite">
        {pending && 'Зберігаємо…'}
        {deleting && 'Видаляємо…'}
        {!busy && deleteError && <span style={{ color: '#c00' }}>{deleteError}</span>}
        {!busy && !deleteError && state.kind === 'error' && <span style={{ color: '#c00' }}>{state.message}</span>}
        {!busy && !deleteError && state.kind === 'ok' && 'Збережено'}
      </span>
    </form>
  )
}
