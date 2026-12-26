'use client'

import { startTransition, useActionState, useEffect, useRef, useState, type SubmitEvent } from 'react'

import { adjustStock } from '../api/adjustStock'
import type { AdminVariant } from '../api/getProductVariants'
import { STOCK_MOVEMENT_KIND_LABELS, type AdjustStockState, type StockMovementKind } from '../model/stockForm'

const initialState: AdjustStockState = { kind: 'idle' }

type Props = {
  productId: string
  variant: AdminVariant
}

// Прихід або коригування за ?stock=<id>. Підказки — з поточних чисел варіанта; після успіху
// сторінка перерендериться (revalidate), і числа оновляться
export function AdjustStockForm({ productId, variant }: Props) {
  const [state, formAction, pending] = useActionState(adjustStock, initialState)
  const [kind, setKind] = useState<StockMovementKind>('arrival')
  const deltaRef = useRef<HTMLInputElement>(null)
  const reasonRef = useRef<HTMLTextAreaElement>(null)

  const shelf = variant.stock + variant.reserved

  // Після успіху кількість і причину очищаємо: повторне «Зберегти» з тим самим +10 тоді не пройде
  // перевірку, а не додасть ще 10. Тип лишаємо — часто вносять кілька рухів одного типу
  useEffect(() => {
    if (state.kind !== 'ok') return
    if (deltaRef.current) deltaRef.current.value = ''
    if (reasonRef.current) reasonRef.current.value = ''
  }, [state])

  // Як в інших формах адмінки: не <form action>, щоб при помилці введене лишалось
  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    startTransition(() => formAction(formData))
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 480 }}>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="variantId" value={variant.id} />

      <p style={{ margin: 0 }}>
        У продажу: {variant.stock} · Зарезервовано: {variant.reserved} · Має бути на полиці: {shelf}
      </p>

      <fieldset style={{ display: 'flex', gap: 16, border: 'none', padding: 0, margin: 0 }} disabled={pending}>
        {(Object.keys(STOCK_MOVEMENT_KIND_LABELS) as StockMovementKind[]).map((value) => (
          <label key={value} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <input
              type="radio"
              name="kind"
              value={value}
              defaultChecked={value === 'arrival'}
              onChange={() => setKind(value)}
            />
            {STOCK_MOVEMENT_KIND_LABELS[value]}
          </label>
        ))}
      </fieldset>

      {kind === 'correction' && (
        <small>
          Нарахували на полиці не {shelf}? Введіть різницю: нараховано − {shelf}.
        </small>
      )}

      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {kind === 'arrival' ? 'Кількість пар' : 'Зміна (зі знаком, як-от -2)'}
        <input ref={deltaRef} name="delta" inputMode="numeric" size={8} disabled={pending} />
      </label>

      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {kind === 'arrival' ? 'Причина (необов’язково, напр. номер накладної постачальника)' : 'Причина'}
        <textarea ref={reasonRef} name="reason" rows={2} maxLength={500} disabled={pending} />
      </label>

      <div>
        {/* disabled під час pending — від звичайного подвійного кліку; повний захист — у «Відкладеному» */}
        <button type="submit" disabled={pending}>
          Зберегти
        </button>
      </div>

      <p aria-live="polite" style={{ minHeight: '1.5em', margin: 0 }}>
        {pending && 'Зберігаємо…'}
        {!pending && state.kind === 'error' && <span style={{ color: '#c00' }}>{state.message}</span>}
        {!pending && state.kind === 'ok' && `Готово. У продажу тепер: ${state.stock}`}
      </p>
    </form>
  )
}
