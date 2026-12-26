import { createSlice, PayloadAction } from '@reduxjs/toolkit'
import type { CartItem, FreshCartVariant } from './types'
import { MAX_QUANTITY } from '@/shared/config/cart'

export type CartState = {
  items: CartItem[]
}

// Селектор приймає лише свою частину стану — нижчим шарам не потрібен RootState з app
export const selectCartItems = (state: { cart: CartState }) => state.cart.items

function isAddable(item: CartItem): boolean {
  return item.quantity < item.stock && item.quantity < MAX_QUANTITY
}

const initialState: CartState = {
  items: [],
}

const cartSlice = createSlice({
  name: 'cart',
  initialState,
  reducers: {
    addItem: (state, action: PayloadAction<Omit<CartItem, 'quantity'>>) => {
      const existingItem = state.items.find(item => item.variant_id === action.payload.variant_id)
      
      if (existingItem) {
        // Кошик зберігає знімок (назва, колір, ціна, фото, залишок) на момент додавання.
        // Повторне додавання оновлює його свіжими даними з каталогу, інакше покупець бачив би
        // стару ціну, а при оформленні — іншу. Гроші це не зачіпає: create_order бере ціну з бази.
        // Кількість — своя; isAddable перевіряємо вже за свіжим stock
        Object.assign(existingItem, { ...action.payload, quantity: existingItem.quantity })
        // Залишок міг зменшитись: не показувати в кошику більше, ніж можна купити.
        // stock тут ≥ 1 — розпроданий варіант на сторінці товару не додати (кнопка в VariantSelector
        // вимкнена при stock = 0). Якщо це правило колись зміниться — тут потрібен Math.max(…, 1)
        existingItem.quantity = Math.min(existingItem.quantity, existingItem.stock)
        // Варіант знову можна купити — позначка зі звірки вже неактуальна
        existingItem.unavailable = false
        if (isAddable(existingItem)) {
          existingItem.quantity += 1
        }
      } else {
        // Якщо товару ще немає в кошику, додаємо його з quantity: 1
        state.items.push({ ...action.payload, quantity: 1 })
      }
    },

    increaseQuantity: (state, action: PayloadAction<string>) => {
      const item = state.items.find(item => item.variant_id === action.payload)
      if (item && isAddable(item)) {
        item.quantity += 1
      }
    },

    decreaseQuantity: (state, action: PayloadAction<string>) => {
      const item = state.items.find(item => item.variant_id === action.payload)
      if (item && item.quantity > 1) {
        item.quantity -= 1
      }
    },

    removeItem: (state, action: PayloadAction<string>) => {
      state.items = state.items.filter(item => item.variant_id !== action.payload)
    },

    clearCart: (state) => {
      state.items = []
    },

    hydrateCart: (state, action: PayloadAction<CartItem[]>) => {
      state.items = action.payload
    },

    // Звірка з базою (useCartSync): оновлює знімок, як addItem, і обрізає кількість до залишку.
    // Варіант, якого немає у відповіді або зі stock = 0, лишається в кошику з unavailable —
    // покупець має побачити, що зникло, а не втратити позицію мовчки
    syncCart: (state, action: PayloadAction<FreshCartVariant[]>) => {
      const byId = new Map(action.payload.map((variant) => [variant.variant_id, variant]))
      for (const item of state.items) {
        const variant = byId.get(item.variant_id)
        if (!variant) {
          item.unavailable = true
          continue
        }
        Object.assign(item, variant)
        if (variant.stock === 0) {
          // Кількість не обнуляємо: позиція лише приглушена, покупець видалить її сам
          item.unavailable = true
          continue
        }
        item.unavailable = false
        item.quantity = Math.min(item.quantity, variant.stock)
      }
    },
  },
})

export const { addItem, increaseQuantity, decreaseQuantity, removeItem, clearCart, hydrateCart, syncCart } =
  cartSlice.actions
export default cartSlice.reducer