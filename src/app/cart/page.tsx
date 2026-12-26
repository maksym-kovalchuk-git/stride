'use client'

import { useDispatch, useSelector } from 'react-redux'

import { increaseQuantity, decreaseQuantity, removeItem, clearCart, selectCartItems } from '@/entities/cart/model/cartSlice'
import { useCartSync } from '@/entities/cart/model/useCartSync'
import { CartSyncMessages } from '@/entities/cart/ui/CartSyncMessages'
import { MAX_QUANTITY } from '@/shared/config/cart'
import { PendingOrderBanner } from '@/features/checkout/ui/PendingOrderBanner'

import Link from 'next/link'


export default function CartPage() {
  const items = useSelector(selectCartItems)
  const dispatch = useDispatch()
  // Одразу показуємо знімок з localStorage, а звірка з базою йде у фоні
  const { syncing, messages, hasUnavailable } = useCartSync()

  // Позиції, яких немає в наявності, в суму не входять: купити їх однаково не вийде
  const totalPrice = items.reduce((sum, item) => {
    return item.unavailable ? sum : sum + (item.price * item.quantity)
  }, 0)

  // Поки звірка не завершилась — не оформлюємо зі старими даними
  const checkoutBlocked = syncing || hasUnavailable

  return (
    <div style={{ padding: 40 }}>
      <h1>Кошик</h1>
      <PendingOrderBanner />
        {items.length === 0 ? (
          <p>Кошик порожній</p>
        ) : (
          <div className="flex gap-4">
            <div>
              <CartSyncMessages messages={messages} />
              {items.map((item) => (
                <div key={item.variant_id} style={{ marginBottom: 16, opacity: item.unavailable ? 0.5 : 1 }}>
                  <p>{item.name} - {item.brand_name}</p>
                  {/* Порожній src змусив би браузер ще раз завантажити сторінку — без фото показуємо заглушку */}
                  {item.image_url ? (
                    <img src={item.image_url} alt={item.name} style={{ width: 100, height: 100, objectFit: 'cover' }} />
                  ) : (
                    <div aria-hidden style={{ width: 100, height: 100, background: '#f2f2f2' }} />
                  )}
                  <p>Розмір: {item.size}, Колір: {item.color}</p>
                  {item.unavailable ? (
                    <p style={{ color: '#c00', fontWeight: 600 }}>Немає в наявності</p>
                  ) : (
                    <p>Ціна: {item.price} грн, Кількість: {item.quantity}</p>
                  )}
                  {!item.unavailable && (
                    <>
                      <button
                        onClick={() => dispatch(increaseQuantity(item.variant_id))}
                        disabled={item.quantity >= item.stock || item.quantity >= MAX_QUANTITY}
                      >+</button>
                      <button
                        onClick={() => dispatch(decreaseQuantity(item.variant_id))}
                        disabled={item.quantity < 2}
                      >-</button>
                    </>
                  )}
                  <button onClick={() => dispatch(removeItem(item.variant_id))}>Видалити</button>
                </div>
              ))}
              <button onClick={() => dispatch(clearCart())}>Очистити кошик</button>
            </div>
            <div>
              <h2>Загальна сума: {totalPrice} грн</h2>
              {/* Неактивна кнопка без Link: клік по disabled усередині посилання все одно міг би перейти */}
              {checkoutBlocked ? (
                <>
                  <button disabled>Оформити замовлення</button>
                  <p style={{ margin: '8px 0 0' }}>
                    <small>
                      {syncing
                        ? 'Перевіряємо ціни й наявність…'
                        : 'Видаліть товари, яких немає в наявності, щоб оформити замовлення.'}
                    </small>
                  </p>
                </>
              ) : (
                <Link href="/checkout">
                  <button>Оформити замовлення</button>
                </Link>
              )}
            </div>
          </div>
        )}
    </div>
  )
}
