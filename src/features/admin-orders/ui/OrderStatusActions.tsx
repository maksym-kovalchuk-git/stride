'use client'

import { useActionState } from 'react'

import { setOrderStatus } from '../api/setOrderStatus'
import { statusLabel } from '../model/orderFormat'
import {
  allowedTransitions,
  TRANSITION_BUTTON_LABELS,
  type SetOrderStatusState,
} from '../model/orderTransitions'

// Підтвердження — для будь-якого скасування: воно незворотне (товар повертається на склад,
// а повернути cancelled назад нічим), а для оплаченого карткою ще й потребує повернення коштів
const CANCEL_PAID_CONFIRM =
  'Замовлення оплачене карткою. Після скасування кошти доведеться повернути вручну. Скасувати?'
const CANCEL_CONFIRM = 'Скасувати замовлення? Товар повернеться на склад, відновити замовлення не вийде.'

const initialState: SetOrderStatusState = { kind: 'idle' }

type Props = {
  orderId: string
  status: string
  // Оплачене карткою: скасування потребує ручного повернення коштів
  paidByCard: boolean
}

export function OrderStatusActions({ orderId, status, paidByCard }: Props) {
  const [state, formAction, pending] = useActionState(setOrderStatus, initialState)
  // Кнопки — лише для дозволених переходів; база однаково перевірить сама
  const targets = allowedTransitions(status)

  if (targets.length === 0) {
    return <p>Для статусу «{statusLabel(status)}» дій немає.</p>
  }

  return (
    <form action={formAction}>
      <input type="hidden" name="orderId" value={orderId} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {targets.map((target) => (
          <button
            key={target}
            type="submit"
            name="status"
            value={target}
            disabled={pending}
            onClick={(event) => {
              // preventDefault на click кнопки зупиняє саму відправку форми,
              // тож дія не викликається
              if (
                target === 'cancelled' &&
                !window.confirm(paidByCard ? CANCEL_PAID_CONFIRM : CANCEL_CONFIRM)
              ) {
                event.preventDefault()
              }
            }}
            style={target === 'cancelled' ? { color: '#c00' } : undefined}
          >
            {TRANSITION_BUTTON_LABELS[target]}
          </button>
        ))}
      </div>
      <p aria-live="polite" style={{ minHeight: '1.5em' }}>
        {pending && 'Зберігаємо…'}
        {!pending && state.kind === 'error' && <span style={{ color: '#c00' }}>{state.message}</span>}
        {!pending && state.kind === 'ok' && `Статус змінено: ${statusLabel(state.status)}`}
      </p>
    </form>
  )
}
