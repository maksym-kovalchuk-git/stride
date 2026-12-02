import Link from 'next/link'
import { z } from 'zod'

import { formatMoney } from '@/shared/lib/format'
import { createClient } from '@/shared/lib/supabase/server'

// Список товарів адмінки. Серверний компонент, як список замовлень: читання серверним клієнтом
// під RLS. Приховані товари (is_active = false) адмін бачить завдяки політиці
// "Admins can manage products" (0002): for all дозволяє й select.

const PAGE_SIZE = 20

const STATUS_FILTERS = [
  { value: 'all', label: 'Усі' },
  { value: 'active', label: 'Активні' },
  { value: 'hidden', label: 'Приховані' },
] as const

type StatusFilter = (typeof STATUS_FILTERS)[number]['value']

// Адресу може змінити будь-хто: невідоме значення — all / сторінка 1 / без пошуку, а не помилка
const searchSchema = z.object({
  q: z.string().trim().max(100).catch(''),
  status: z.enum(STATUS_FILTERS.map((f) => f.value) as [StatusFilter, ...StatusFilter[]]).catch('all'),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
})

// Клієнт без згенерованих типів не знає зв'язків, тож рядок описуємо явно.
// brands і categories — «багато до одного» (об'єкт), product_variants — «один до багатьох» (масив)
type ProductRow = {
  id: string
  name: string
  slug: string
  base_price: number
  is_active: boolean | null
  created_at: string
  brands: { name: string } | null
  categories: { name: string } | null
  product_variants: { stock: number }[]
}

// У ilike % означає «будь-що», а _ — «будь-який символ»: без екранування пошук «100%»
// знайшов би все, що починається на «100». \ екрануємо першим, бо це сам символ екранування
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`)
}

function buildHref(params: { q: string; status: StatusFilter; page?: number }): string {
  const sp = new URLSearchParams()
  if (params.q) sp.set('q', params.q)
  if (params.status !== 'all') sp.set('status', params.status)
  if (params.page && params.page > 1) sp.set('page', String(params.page))
  const query = sp.toString()
  return query ? `/admin/products?${query}` : '/admin/products'
}

export default async function AdminProductsPage({ searchParams }: PageProps<'/admin/products'>) {
  const { q, status, page } = searchSchema.parse(await searchParams)
  const from = (page - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE - 1

  const supabase = await createClient()

  let query = supabase
    .from('products')
    .select(
      'id, name, slug, base_price, is_active, created_at, ' +
        'brands(name), categories(name), product_variants(stock)',
      { count: 'exact' },
    )

  if (status === 'active') {
    query = query.eq('is_active', true)
  } else if (status === 'hidden') {
    // is_active nullable (0001), а покупцям видно лише is_active = true (політика каталогу),
    // тож null — теж прихований: not is true ловить і false, і null
    query = query.not('is_active', 'is', true)
  }

  if (q) {
    query = query.ilike('name', `%${escapeLike(q)}%`)
  }

  // id — другий ключ: стабільний порядок на межі сторінок при однаковому created_at
  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .order('id')
    .range(from, to)

  // PGRST103: сторінка за межами списку — не збій, просто порожньо
  const outOfRange = error?.code === 'PGRST103'
  if (error && !outOfRange) {
    console.error('admin products: failed to load products', error)
    throw new Error('Failed to load products')
  }

  const products = outOfRange ? [] : ((data as ProductRow[] | null) ?? [])
  const total = count ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1>Товари</h1>
        {/* Сторінка створення — наступний крок */}
        <Link href="/admin/products/new">+ Новий товар</Link>
      </div>

      {/* GET-форма: пошук потрапляє в адресу (?q=…), як фільтри; статус зберігаємо прихованим полем */}
      <form method="GET" style={{ display: 'flex', gap: 8, margin: '16px 0' }}>
        {status !== 'all' && <input type="hidden" name="status" value={status} />}
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Пошук за назвою"
          maxLength={100}
          style={{ padding: 6, width: 280 }}
        />
        <button type="submit">Знайти</button>
        {q && <Link href={buildHref({ q: '', status })}>Скинути</Link>}
      </form>

      <nav style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
        {STATUS_FILTERS.map((f) => (
          <Link
            key={f.value}
            href={buildHref({ q, status: f.value })}
            style={{ fontWeight: f.value === status ? 700 : 400 }}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      {products.length === 0 ? (
        <p>
          Товарів немає.{' '}
          {page > 1 && <Link href={buildHref({ q, status })}>На першу сторінку</Link>}
        </p>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ textAlign: 'left' }}>
              <th>Назва</th>
              <th>Бренд</th>
              <th>Категорія</th>
              <th>Базова ціна</th>
              <th>Варіантів</th>
              <th>Залишок</th>
              <th>Стан</th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => {
              const variants = product.product_variants ?? []
              const totalStock = variants.reduce((sum, v) => sum + v.stock, 0)
              return (
                <tr key={product.id} style={{ borderTop: '1px solid #eee' }}>
                  <td>
                    <Link href={`/admin/products/${product.id}`}>{product.name}</Link>
                  </td>
                  <td>{product.brands?.name ?? '—'}</td>
                  <td>{product.categories?.name ?? '—'}</td>
                  <td>{formatMoney(product.base_price)}</td>
                  <td>{variants.length}</td>
                  {/* Залишок у продажу (stock); резерв у замовленнях — на сторінці товару */}
                  <td style={totalStock === 0 ? { color: '#c00' } : undefined}>{totalStock}</td>
                  {/* null — прихований: політика каталогу пускає лише is_active = true */}
                  <td>{product.is_active === true ? 'Активний' : 'Прихований'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      {total > PAGE_SIZE && (
        <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginTop: 16 }}>
          {page > 1 ? <Link href={buildHref({ q, status, page: page - 1 })}>← Назад</Link> : <span />}
          <span>
            Сторінка {page} з {totalPages}
          </span>
          {page < totalPages && <Link href={buildHref({ q, status, page: page + 1 })}>Далі →</Link>}
        </div>
      )}
    </div>
  )
}
