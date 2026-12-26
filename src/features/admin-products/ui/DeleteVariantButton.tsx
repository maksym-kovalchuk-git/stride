'use client'

import { startTransition, useActionState, type SubmitEvent } from 'react'

import { deleteVariant } from '../api/deleteVariant'
import type { VariantActionState } from '../model/variantForm'

const initialState: VariantActionState = { kind: 'idle' }

type Props = {
  productId: string
  variantId: string
  label: string
}

// Показується лише для stock = 0. Чи є варіант у замовленнях, не перевіряємо:
// база відповість 23503, і дія покаже зрозумілий текст
export function DeleteVariantButton({ productId, variantId, label }: Props) {
  const [state, formAction, pending] = useActionState(deleteVariant, initialState)

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!window.confirm(`Видалити варіант ${label}?`)) return
    const formData = new FormData(event.currentTarget)
    startTransition(() => formAction(formData))
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'inline' }}>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="variantId" value={variantId} />
      <button type="submit" disabled={pending}>
        {pending ? 'Видаляємо…' : 'Видалити'}
      </button>
      {!pending && state.kind === 'error' && (
        <div style={{ color: '#c00', maxWidth: 280 }}>{state.message}</div>
      )}
    </form>
  )
}
