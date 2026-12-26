'use client'

import Link from 'next/link'
import { startTransition, useActionState, type SubmitEvent } from 'react'

import { updateVariant } from '../api/saveVariant'
import type { VariantActionState } from '../model/variantForm'
import type { AdminVariant } from '../api/getProductVariants'

const initialState: VariantActionState = { kind: 'idle' }

type Props = {
  productId: string
  variant: AdminVariant
}

// Редагування за ?variant=<id>. Лише SKU і власна ціна: розмір і колір незмінні (0020).
// Після успіху дія переводить на сторінку товару без ?variant, і форма закривається
export function EditVariantForm({ productId, variant }: Props) {
  const [state, formAction, pending] = useActionState(updateVariant, initialState)

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    startTransition(() => formAction(formData))
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 400 }}>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="variantId" value={variant.id} />

      <p style={{ margin: 0 }}>
        Розмір {variant.size}, колір {variant.colorName}
        <br />
        <small>Інший розмір чи колір — створіть новий варіант.</small>
      </p>

      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        SKU
        <input name="sku" defaultValue={variant.sku} maxLength={64} disabled={pending} />
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        Власна ціна, грн (порожньо — базова ціна товару)
        <input
          name="priceOverride"
          defaultValue={variant.priceOverride === null ? '' : String(variant.priceOverride)}
          inputMode="decimal"
          disabled={pending}
        />
      </label>

      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <button type="submit" disabled={pending}>
          Зберегти
        </button>
        <Link href={`/admin/products/${productId}`}>Скасувати</Link>
      </div>

      <p aria-live="polite" style={{ minHeight: '1.5em', margin: 0 }}>
        {pending && 'Зберігаємо…'}
        {!pending && state.kind === 'error' && <span style={{ color: '#c00' }}>{state.message}</span>}
      </p>
    </form>
  )
}
