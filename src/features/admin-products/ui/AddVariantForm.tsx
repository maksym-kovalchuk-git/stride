'use client'

import { startTransition, useActionState, useEffect, useRef, type SubmitEvent } from 'react'

import { createVariant } from '../api/saveVariant'
import type { VariantActionState } from '../model/variantForm'

const initialState: VariantActionState = { kind: 'idle' }

type Props = {
  productId: string
  colors: { id: string; name: string }[]
}

// Новий варіант під таблицею. Залишок тут не вводиться: варіант стартує з 0,
// пари на нього — приходом
export function AddVariantForm({ productId, colors }: Props) {
  const [state, formAction, pending] = useActionState(createVariant, initialState)
  const formRef = useRef<HTMLFormElement>(null)

  // Як у формі товару: не <form action>, щоб при помилці введене лишалось.
  // Після успіху очищаємо самі — під наступний варіант
  useEffect(() => {
    if (state.kind === 'ok') formRef.current?.reset()
  }, [state])

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    startTransition(() => formAction(formData))
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'end' }}>
      <input type="hidden" name="productId" value={productId} />
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        Розмір
        <input name="size" inputMode="decimal" size={5} disabled={pending} />
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        Колір
        <select name="colorId" defaultValue="" disabled={pending}>
          <option value="">— виберіть —</option>
          {colors.map((color) => (
            <option key={color.id} value={color.id}>
              {color.name}
            </option>
          ))}
        </select>
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        SKU
        <input name="sku" maxLength={64} disabled={pending} />
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        Власна ціна, грн (необов&apos;язково)
        <input name="priceOverride" inputMode="decimal" size={10} disabled={pending} />
      </label>
      <button type="submit" disabled={pending}>
        Додати варіант
      </button>

      <p aria-live="polite" style={{ flexBasis: '100%', minHeight: '1.5em', margin: 0 }}>
        {pending && 'Зберігаємо…'}
        {!pending && state.kind === 'error' && <span style={{ color: '#c00' }}>{state.message}</span>}
        {!pending && state.kind === 'ok' && 'Варіант додано'}
      </p>
    </form>
  )
}
