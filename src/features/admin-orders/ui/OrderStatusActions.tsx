'use client'

import { startTransition, useActionState, type SubmitEvent } from 'react'

import { setOrderStatus } from '../api/setOrderStatus'
import { statusLabel } from '@/entities/order/model/orderFormat'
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
  const canShip = targets.includes('shipped')

  // Не <form action={formAction}>: після такої відправки React очищає поля форми, і якщо база
  // відхилить ТТН, адмін втратить введений номер. Тут відправка та сама, але без очищення
  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    // submitter потрібен, щоб у FormData потрапили name/value натиснутої кнопки (status)
    const formData = new FormData(event.currentTarget, event.nativeEvent.submitter)

    if (
      formData.get('status') === 'cancelled' &&
      !window.confirm(paidByCard ? CANCEL_PAID_CONFIRM : CANCEL_CONFIRM)
    ) {
      return
    }

    startTransition(() => formAction(formData))
  }

  if (targets.length === 0) {
    return <p>Для статусу «{statusLabel(status)}» дій немає.</p>
  }

  return (
    <form onSubmit={handleSubmit}>
      <input type="hidden" name="orderId" value={orderId} />

      {canShip && (
        // Без required: він діяв би на всю форму, а скасуванню ТТН не потрібна.
        // Обов'язковість і формат перевіряє база, помилка приходить у рядок повідомлень нижче
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8, maxWidth: 260 }}>
          Номер ТТН (для відправки)
          <input
            type="text"
            name="ttn"
            inputMode="numeric"
            autoComplete="off"
            placeholder="20 4500 1234 5678"
            disabled={pending}
          />
        </label>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {targets.map((target) => (
          <button
            key={target}
            type="submit"
            name="status"
            value={target}
            disabled={pending}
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
