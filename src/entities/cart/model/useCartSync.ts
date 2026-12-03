'use client'

import { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector, useStore } from 'react-redux'

import { fetchCartVariants } from '../api/fetchCartVariants'
import { selectCartItems, syncCart, type CartState } from './cartSlice'
import { diffCart } from './diffCart'

type SyncResult = { status: 'pending' } | { status: 'done'; messages: string[] } | { status: 'failed' }

// Звірка кошика з базою при відкритті сторінки (кошик, оформлення): свіжі ціни, залишки, назви.
//
// Старт — коли в кошику з'являються позиції, а не при монтуванні: StoreProvider відновлює
// кошик з localStorage у своєму useEffect, а ефекти дочірніх компонентів виконуються раніше
// за батьківські, тож при монтуванні кошик ще порожній. Один раз на сторінку (ref) — зокрема
// й у StrictMode, де ефект запускається двічі.
//
// Якщо запит упав, лишаємо знімок і не блокуємо оформлення: create_order однаково перевіряє
// ціни й залишки в базі
export function useCartSync() {
  const store = useStore<{ cart: CartState }>()
  const dispatch = useDispatch()
  const items = useSelector(selectCartItems)
  const hasItems = items.length > 0

  const [result, setResult] = useState<SyncResult>({ status: 'pending' })
  const startedRef = useRef(false)

  useEffect(() => {
    if (!hasItems || startedRef.current) return
    startedRef.current = true

    const variantIds = store.getState().cart.items.map((item) => item.variant_id)
    fetchCartVariants(variantIds)
      .then((fresh) => {
        // Повідомлення — за станом на момент відповіді, до оновлення знімка
        const messages = diffCart(store.getState().cart.items, fresh)
        dispatch(syncCart(fresh))
        setResult({ status: 'done', messages })
      })
      .catch((error: unknown) => {
        console.error('useCartSync: failed to fetch cart variants', error)
        setResult({ status: 'failed' })
      })
  }, [hasItems, store, dispatch])

  const failed = result.status === 'failed'
  return {
    // Порожній кошик звіряти нічого; інакше — поки не прийшла відповідь
    syncing: hasItems && result.status === 'pending',
    messages: result.status === 'done' ? result.messages : [],
    // Позначки з минулої звірки після невдалої не блокують: дані могли застаріти в будь-який бік
    hasUnavailable: !failed && items.some((item) => item.unavailable),
  }
}
