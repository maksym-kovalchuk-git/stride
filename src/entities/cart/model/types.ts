export type CartItem = {
  variant_id: string
  image_url: string
  brand_name: string
  name: string
  size: number
  color: string
  quantity: number
  price: number
  stock: number
  product_id: string
  // Звірка з базою не знайшла варіант (видалений, товар приховано) або stock = 0.
  // Позицію не видаляємо мовчки: покупець має побачити, що зникло
  unavailable?: boolean
}

// Свіжий знімок варіанта з бази — ті самі поля, що addItem кладе в кошик
export type FreshCartVariant = Omit<CartItem, 'quantity' | 'unavailable'>
