'use client'

import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useDispatch, useSelector } from 'react-redux'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import toast from 'react-hot-toast'

import { schema } from '../model/schema'
import { getOrderErrorMessage, DEFAULT_ORDER_ERROR } from '../model/orderErrors'
import { requestPayment } from '../model/requestPayment'
import { clearCart, selectCartItems } from '@/entities/cart/model/cartSlice'
import { useCartSync } from '@/entities/cart/model/useCartSync'
import { CartSyncMessages } from '@/entities/cart/ui/CartSyncMessages'
import { randomUUID } from '@/shared/lib/randomUUID'

import { CityAutocomplete } from './CityAutocomplete'
import { WarehouseAutocomplete } from './WarehouseAutocomplete'

import type { City, Warehouse } from '@/entities/delivery/model/types'
import type { CheckoutFormData } from '../model/schema'

export function DeliveryForm() {
  const { register, handleSubmit, setValue, watch, formState: { errors, isSubmitting, isSubmitted } } = useForm<CheckoutFormData>({
    resolver: zodResolver(schema),
  })

  const items = useSelector(selectCartItems)
  const dispatch = useDispatch()
  const router = useRouter()
  // Між кошиком і оплатою могло минути чимало часу — звіряємо ще раз
  const { syncing, messages, hasUnavailable } = useCartSync()

  // Один ключ на спробу оформлення: створюється один раз при монтуванні,
  // змінюється лише після 400/409 (див. onSubmit)
  const idempotencyKeyRef = useRef<string | null>(null)
  if (idempotencyKeyRef.current === null) {
    idempotencyKeyRef.current = randomUUID()
  }

  const [cityText, setCityText] = useState('')
  const [warehouseText, setWarehouseText] = useState('')

  // Між submit() форми LiqPay і переходом onSubmit уже завершився — кнопку тримаємо вимкненою
  const [isRedirecting, setIsRedirecting] = useState(false)

  // Кнопка «Назад» з LiqPay відновлює сторінку з bfcache разом зі станом — інакше кнопка лишилась би вимкненою
  useEffect(() => {
    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) setIsRedirecting(false)
    }
    window.addEventListener('pageshow', handlePageShow)
    return () => window.removeEventListener('pageshow', handlePageShow)
  }, [])

  const cityRef = watch('cityRef')

  function resetWarehouse() {
    setWarehouseText('')
    setValue('warehouseRef', '', { shouldValidate: isSubmitted })
  }

  // Ручне редагування скидає вибір: валідне місто = явний клік по списку.
  // Автокомпліт при кліку спершу викликає onChange, потім onSelect, тож вибір відновлюється одразу
  function handleCityTextChange(text: string) {
    setCityText(text)
    setValue('cityRef', '', { shouldValidate: isSubmitted })
    resetWarehouse()
  }

  function handleWarehouseTextChange(text: string) {
    setWarehouseText(text)
    setValue('warehouseRef', '', { shouldValidate: isSubmitted })
  }

  function handleSelectCity(city: City) {
    setValue('cityRef', city.ref, { shouldValidate: true })
  }

  function handleSelectWarehouse(warehouse: Warehouse) {
    setValue('warehouseRef', warehouse.ref, { shouldValidate: true })
  }

  // Оплата щойно створеного замовлення — та сама логіка, що на сторінці успіху й у банері
  async function goToPayment(orderId: string) {
    const result = await requestPayment(orderId)

    switch (result.kind) {
      case 'redirected':
        setIsRedirecting(true)
        return
      case 'already_paid':
        // Оплату вже підтвердив webhook (наприклад, попередня спроба) — показуємо результат
        router.push(`/checkout/success?orderId=${orderId}`)
        return
      case 'processing':
        // «Назад» з LiqPay і повторне «Оформити»: той самий ключ — те саме замовлення, спроба ще в банку.
        // Ключ лишаємо: замовлення живе далі
        router.push(`/checkout/success?orderId=${orderId}`)
        return
      case 'closed':
        // Це замовлення оплатити вже не вийде — новий ключ, щоб наступне натискання створило нове
        idempotencyKeyRef.current = randomUUID()
        toast.error(result.message)
        return
      case 'error':
        // Ключ лишаємо: наступне натискання поверне те саме замовлення й дасть нову спробу
        toast.error(result.message)
        return
      default: {
        const unhandled: never = result
        throw new Error(`Unhandled payment result: ${JSON.stringify(unhandled)}`)
      }
    }
  }

  async function onSubmit(data: CheckoutFormData) {
    if (items.length === 0) {
      toast.error('Кошик порожній')
      return
    }
    // Кнопка в цих станах вимкнена; перевірка — на випадок відправки форми Enter-ом
    if (syncing || hasUnavailable) return

    let res: Response
    try {
      res = await fetch('/api/checkout/create_order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: idempotencyKeyRef.current,
          // Назви міста й відділення сервер бере з Нової Пошти за ref — їх не надсилаємо
          formData: data,
          // Ціну, назву й фото сервер не приймає — лише що і скільки
          items: items.map(({ variant_id, quantity }) => ({ variant_id, quantity })),
        }),
      })
    } catch {
      // Мережева помилка: замовлення могло створитись — ключ лишаємо, повтор поверне те саме
      toast.error(DEFAULT_ORDER_ERROR)
      return
    }

    const body = await res.json().catch(() => null)

    if (!res.ok) {
      // 400/409: користувач щось змінить, тож наступна спроба — нова. На 500 ключ лишаємо.
      // Автоматично не повторюємо: старе замовлення могло створитись і висіти резервом
      if (res.status === 400 || res.status === 409) {
        idempotencyKeyRef.current = randomUUID()
      }
      toast.error(getOrderErrorMessage(body?.error))
      return
    }

    if (!body) {
      toast.error(DEFAULT_ORDER_ERROR)
      return
    }

    if (body.nextStep === 'success') {
      dispatch(clearCart())
      router.push(`/checkout/success?orderId=${body.orderId}`)
      return
    }

    // nextStep === 'pay': кошик не чистимо до підтвердженої оплати
    await goToPayment(body.orderId)
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <CartSyncMessages messages={messages} />
      {hasUnavailable && (
        <p style={{ color: '#c00' }}>
          У кошику є товари, яких немає в наявності. <Link href="/cart">Повернутися в кошик</Link>
        </p>
      )}
      <input
        {...register('firstName')}
        placeholder="Name"
      />
      {errors.firstName && <span>{errors.firstName.message}</span>}
      <input
        {...register('lastName')}
        placeholder="Last Name"
      />
      {errors.lastName && <span>{errors.lastName.message}</span>}
      <input
        {...register('phone')}
        placeholder="Phone"
      />
      {errors.phone && <span>{errors.phone.message}</span>}
      <CityAutocomplete
        value={cityText}
        onChange={handleCityTextChange}
        onSelect={handleSelectCity}
      />
      {errors.cityRef && <span>{errors.cityRef.message}</span>}
      {/* key: нове місто — новий екземпляр із порожнім списком, без відділень попереднього міста */}
      <WarehouseAutocomplete
        key={cityRef ?? ''}
        cityRef={cityRef ?? ''}
        value={warehouseText}
        onChange={handleWarehouseTextChange}
        onSelect={handleSelectWarehouse}
      />
      {errors.warehouseRef && <span>{errors.warehouseRef.message}</span>}
      <input type="radio" value="card_online" {...register('paymentMethod')} /> Card Online
      <input type="radio" value="after_delivery" {...register('paymentMethod')} /> After Delivery
      {errors.paymentMethod && <span>{errors.paymentMethod.message}</span>}
      <button type="submit" disabled={isSubmitting || isRedirecting || syncing || hasUnavailable}>
        {isRedirecting
          ? 'Переходимо до оплати…'
          : isSubmitting
            ? 'Оформлюємо…'
            : syncing
              ? 'Перевіряємо ціни й наявність…'
              : 'Оформити замовлення'}
      </button>
    </form>
  )
}
