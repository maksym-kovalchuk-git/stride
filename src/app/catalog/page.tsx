import { getBrands } from '@/entities/brand/api/getBrands'
import { getCategories } from '@/entities/category/api/getCategories'
import { getFilterColors } from '@/entities/color/api/getFilterColors'
import { getProducts } from '@/entities/product/api/getProducts'
import { GENDER_LABELS, PRODUCT_GENDERS, PRODUCT_SEASONS, SEASON_LABELS } from '@/entities/product/model/attributes'
import { getPreviewImage } from '@/entities/product/model/productImages'
import { productImageUrl } from '@/shared/lib/productImageUrl'
import Link from 'next/link'

type CatalogPageProps = {
  searchParams: Promise<{
    category?: string
    brand?: string
    search?: string
    minPrice?: string
    maxPrice?: string
    size?: string
    color?: string
    season?: string
    gender?: string
  }>
}

const ALL_SIZES = [36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46]

export default async function CatalogPage({ searchParams }: CatalogPageProps) {
  const params = await searchParams

  // Бренди, категорії й кольори — з бази і лише ті, що дають хоча б один товар:
  // клік у фільтрі не веде в порожній каталог
  const [products, brands, categories, colors] = await Promise.all([
    getProducts({
      categorySlug: params.category,
      brandSlug: params.brand,
      search: params.search,
      minPrice: params.minPrice ? Number(params.minPrice) : undefined,
      maxPrice: params.maxPrice ? Number(params.maxPrice) : undefined,
      size: params.size ? Number(params.size) : undefined,
      color: params.color,
      season: params.season,
      gender: params.gender,
    }),
    getBrands(),
    getCategories(),
    getFilterColors(),
  ])
  // За фільтром кольору прев'ю — фото саме цього кольору
  const filterColorId = params.color ? colors.find((color) => color.slug === params.color)?.id : undefined

  const buildUrl = (key: string, value: string | undefined) => {
    const sp = new URLSearchParams(params as Record<string, string>)
    if (value) {
      sp.set(key, value)
    } else {
      sp.delete(key)
    }
    return `/catalog?${sp.toString()}`
  }

  return (
    <div style={{ padding: 40, display: 'flex', gap: 40 }}>
      <aside style={{ minWidth: 200 }}>
        <h3>Категорія</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Link href={buildUrl('category', undefined)}>Всі</Link>
          {/* Показуємо назву, в адресу — slug: перейменування не ламає посилань */}
          {categories.map((category) => (
            <Link key={category.id} href={buildUrl('category', category.slug)}>
              {category.name}
            </Link>
          ))}
        </div>

        <h3 style={{ marginTop: 20 }}>Бренд</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Link href={buildUrl('brand', undefined)}>Всі</Link>
          {brands.map((brand) => (
            <Link key={brand.id} href={buildUrl('brand', brand.slug)}>
              {brand.name}
            </Link>
          ))}
        </div>

        <h3 style={{ marginTop: 20 }}>Стать</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Link href={buildUrl('gender', undefined)}>Всі</Link>
          {PRODUCT_GENDERS.map((gender) => (
            <Link key={gender} href={buildUrl('gender', gender)}>
              {GENDER_LABELS[gender]}
            </Link>
          ))}
        </div>

        <h3 style={{ marginTop: 20 }}>Розмір</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          <Link href={buildUrl('size', undefined)}>Всі</Link>
          {ALL_SIZES.map((s) => (
            <Link key={s} href={buildUrl('size', String(s))} style={{ marginRight: 8 }}>
              {s}
            </Link>
          ))}
        </div>

        <h3 style={{ marginTop: 20 }}>Сезон</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Link href={buildUrl('season', undefined)}>Всі</Link>
          {PRODUCT_SEASONS.map((season) => (
            <Link key={season} href={buildUrl('season', season)}>
              {SEASON_LABELS[season]}
            </Link>
          ))}
        </div>

        <h3 style={{ marginTop: 20 }}>Колір</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Link href={buildUrl('color', undefined)}>Всі</Link>
          {/* Показуємо назву, в адресу — slug: перейменування кольору не ламає посилань */}
          {colors.map((c) => (
            <Link key={c.id} href={buildUrl('color', c.slug)}>
              {c.name}
            </Link>
          ))}
        </div>

        {/* Фільтр ціни */}
        <h3 style={{ marginTop: 20 }}>Ціна, грн</h3>
        <form method="GET" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {/* Приховані поля */}
          {params.category && <input type="hidden" name="category" value={params.category} />}
          {params.brand && <input type="hidden" name="brand" value={params.brand} />}
          {params.search && <input type="hidden" name="search" value={params.search} />}
          {params.size && <input type="hidden" name="size" value={params.size} />}
          {params.color && <input type="hidden" name="color" value={params.color} />}
          {params.season && <input type="hidden" name="season" value={params.season} />}
          {params.gender && <input type="hidden" name="gender" value={params.gender} />}

          <input
            type="number"
            name="minPrice"
            placeholder="Від"
            defaultValue={params.minPrice}
            style={{ padding: 6, width: '100%' }}
          />
          <input
            type="number"
            name="maxPrice"
            placeholder="До"
            defaultValue={params.maxPrice}
            style={{ padding: 6, width: '100%' }}
          />
          <button type="submit" style={{ padding: 6 }}>
            Застосувати
          </button>
        </form>

        <Link href="/catalog" style={{ display: 'block', marginTop: 20 }}>
          Скинути фільтри
        </Link>
      </aside>

      <div style={{ flex: 1 }}>
        <h1>Каталог</h1>

        <form style={{ marginBottom: 20 }}>
          {params.category && <input type="hidden" name="category" value={params.category} />}
          {params.brand && <input type="hidden" name="brand" value={params.brand} />}
          {params.size && <input type="hidden" name="size" value={params.size} />}
          {params.color && <input type="hidden" name="color" value={params.color} />}
          {params.minPrice && <input type="hidden" name="minPrice" value={params.minPrice} />}
          {params.maxPrice && <input type="hidden" name="maxPrice" value={params.maxPrice} />}
          {params.season && <input type="hidden" name="season" value={params.season} />}
          {params.gender && <input type="hidden" name="gender" value={params.gender} />}
          <input
            type="text"
            name="search"
            placeholder="Пошук за назвою..."
            defaultValue={params.search}
            style={{ padding: 8, width: 300 }}
          />
          <button type="submit" style={{ padding: 8, marginLeft: 8 }}>
            Знайти
          </button>
        </form>

        <p>Знайдено: {products.length}</p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 20, marginTop: 20 }}>
          {products.map((product) => (
            <Link key={product.id} href={`/product/${product.slug}`}>
              <div style={{ border: '1px solid #eee', padding: 16 }}>
                {(() => {
                  const preview = getPreviewImage(product, filterColorId)
                  return preview ? (
                    <img
                      src={productImageUrl(preview.storage_path, 600)}
                      alt={product.name}
                      style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover' }}
                    />
                  ) : (
                    <div style={{ width: '100%', aspectRatio: '1 / 1', background: '#f2f2f2' }} />
                  )
                })()}
                <h3>{product.name}</h3>
                <p>{product.brand.name}</p>
                <p>{product.base_price} грн</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}