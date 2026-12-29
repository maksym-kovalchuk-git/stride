'use client'

import { startTransition, useActionState, type SubmitEvent } from 'react'

import { setOrderStatus } from '../api/setOrderStatus'
import { statusLabel } from '@/entities/order/model/orderFormat'
import { BACK_BUTTON_LABELS, backTransition, type SetOrderStatusState } from '../model/orderTransitions'

const initialState: SetOrderStatusState = { kind: 'idle' }

type Props = {
  orderId: string
  status: string
  paymentMethod: string
}

// Крок назад для помилково виставленого статусу. Окрема форма зі своїм useActionState, а не
// кнопка в OrderStatusActions: Enter у полі ТТН не зачепить відкат, а повідомлення не змішуються.
// Сховано в <details>: це рідкісна дія для виправлення помилок, не для щоденної роботи
export function OrderStatusRollback({ orderId, status, paymentMethod }: Props) {
  const [state, formAction, pending] = useActionState(setOrderStatus, initialState)
  const target = backTransition(status, paymentMethod)

  if (!target) return null

  // Як в OrderStatusActions: не <form action>, щоб при помилці введена причина не стиралася
  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget, event.nativeEvent.submitter)
    startTransition(() => formAction(formData))
  }

  return (
    <details style={{ marginTop: 16 }}>
      <summary>Виправити помилковий статус</summary>
      <form onSubmit={handleSubmit} style={{ marginTop: 8 }}>
        <input type="hidden" name="orderId" value={orderId} />
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, maxWidth: 420 }}>
          Причина (обов&apos;язково, потрапить в історію)
          <textarea name="reason" maxLength={500} rows={3} disabled={pending} />
        </label>
        {target === 'processing' && (
          <p style={{ margin: '8px 0' }}>Номер ТТН буде очищено.</p>
        )}
        <button type="submit" name="status" value={target} disabled={pending} style={{ marginTop: 8 }}>
          {BACK_BUTTON_LABELS[target]}
        </button>
        <p aria-live="polite" style={{ minHeight: '1.5em' }}>
          {pending && 'Зберігаємо…'}
          {!pending && state.kind === 'error' && <span style={{ color: '#c00' }}>{state.message}</span>}
          {!pending && state.kind === 'ok' && `Статус повернуто: ${statusLabel(state.status)}`}
        </p>
      </form>
    </details>
  )
}
