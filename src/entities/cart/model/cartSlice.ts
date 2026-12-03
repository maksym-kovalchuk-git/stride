import { createSlice, PayloadAction } from '@reduxjs/toolkit'
import type { CartItem } from './types'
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
  },
})

export const { addItem, increaseQuantity, decreaseQuantity, removeItem, clearCart, hydrateCart } = cartSlice.actions
export default cartSlice.reducer