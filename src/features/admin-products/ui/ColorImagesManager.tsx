'use client'

import { useState, type ChangeEvent } from 'react'

import { productImageUrl } from '@/shared/lib/productImageUrl'

import { deleteProductImage, reorderProductImages, uploadProductImage } from '../api/productImageActions'
import type { AdminProductImage } from '../api/getProductImages'
import { downscaleImage } from '../lib/downscaleImage'
import {
  ACCEPTED_IMAGE_TYPES,
  MAX_IMAGES_PER_COLOR,
  MAX_ORIGINAL_FILE_BYTES,
  type ImageActionResult,
} from '../model/productImages'

type Props = {
  productId: string
  colorId: string
  colorName: string
  // Фото цього кольору, за position
  images: AdminProductImage[]
  // false — варіантів цього кольору вже немає: фото лишились, але нових не додати (color_not_in_product)
  hasVariants: boolean
}

// Фото одного кольору товару: порядок, видалення, завантаження.
// Після кожної дії сторінку оновлює revalidatePath у серверній дії — router.refresh() не потрібен
export function ColorImagesManager({ productId, colorId, colorName, images, hasVariants }: Props) {
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // «назва файлу — причина» для файлів, що не завантажились
  const [failures, setFailures] = useState<string[]>([])

  // Одна операція за раз: поки йде будь-яка, усі кнопки блоку вимкнені
  async function run(action: () => Promise<ImageActionResult>) {
    setBusy(true)
    setError(null)
    setFailures([])
    try {
      const result = await action()
      if (result.kind === 'error') setError(result.message)
    } catch (caught) {
      console.error('ColorImagesManager: action failed', caught)
      setError('Не вдалося виконати дію. Спробуйте ще раз.')
    } finally {
      setBusy(false)
    }
  }

  // Обмін двох сусідів і новий порядок цілком — функція перевіряє, що набір той самий
  function move(index: number, offset: -1 | 1) {
    const ids = images.map((image) => image.id)
    ;[ids[index], ids[index + offset]] = [ids[index + offset], ids[index]]
    void run(() => reorderProductImages(productId, colorId, ids))
  }

  function remove(image: AdminProductImage, index: number) {
    if (!window.confirm(`Видалити фото ${index + 1} кольору «${colorName}»?`)) return
    void run(() => deleteProductImage(productId, image.id))
  }

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const files = Array.from(input.files ?? [])
    if (files.length === 0) return

    setError(null)
    setFailures([])

    const free = MAX_IMAGES_PER_COLOR - images.length
    if (files.length > free) {
      setError(
        free === 0
          ? `У кольору вже ${MAX_IMAGES_PER_COLOR} фото.`
          : `Можна додати ще ${free} з ${MAX_IMAGES_PER_COLOR}, а вибрано ${files.length}. Нічого не завантажено.`,
      )
      input.value = ''
      return
    }

    setBusy(true)
    const failed: string[] = []
    // По черзі, по одному виклику на файл: ліміт тіла дії — один файл, і позиції йдуть по порядку
    for (const [index, file] of files.entries()) {
      setProgress(`Завантажуємо ${index + 1} з ${files.length}…`)

      // Швидка перевірка, щоб не чекати сервер; справжня — там
      if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
        failed.push(`${file.name} — підтримуються JPEG, PNG і WebP`)
        continue
      }
      if (file.size > MAX_ORIGINAL_FILE_BYTES) {
        failed.push(`${file.name} — файл завеликий (до 25 МБ)`)
        continue
      }

      // Зменшуємо в браузері, щоб запит уклався в ліміт; WebP 600/1600 однаково робить сервер
      let upload: File
      try {
        const blob = await downscaleImage(file)
        upload = new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' })
      } catch (caught) {
        // Пошкоджений файл або формат, який браузер не декодує
        console.error('ColorImagesManager: downscale failed', caught)
        failed.push(`${file.name} — не вдалося прочитати зображення`)
        continue
      }

      const formData = new FormData()
      formData.set('productId', productId)
      formData.set('colorId', colorId)
      formData.set('file', upload)
      try {
        const result = await uploadProductImage(formData)
        if (result.kind === 'error') failed.push(`${file.name} — ${result.message}`)
      } catch (caught) {
        // Зокрема, тіло понад ліміт server actions
        console.error('ColorImagesManager: upload failed', caught)
        failed.push(`${file.name} — не вдалося завантажити`)
      }
    }

    setProgress(null)
    setFailures(failed)
    setBusy(false)
    // Щоб той самий файл можна було вибрати ще раз
    input.value = ''
  }

  return (
    <section style={{ marginBottom: 24 }}>
      <h3 style={{ marginBottom: 8 }}>
        {colorName}{' '}
        <small style={{ fontWeight: 400 }}>
          {images.length} / {MAX_IMAGES_PER_COLOR}
        </small>
      </h3>

      {!hasVariants && (
        <p style={{ color: '#b45309', margin: '0 0 8px' }}>
          Варіантів цього кольору вже немає: фото на вітрині не показуються, нових не додати.
        </p>
      )}

      {images.length === 0 ? (
        <p style={{ margin: '0 0 8px' }}>Фото немає — на вітрині буде заглушка.</p>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 8 }}>
          {images.map((image, index) => (
            <figure key={image.id} style={{ margin: 0, width: 140 }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- мініатюра з публічного bucket'а, оптимізація next/image тут не потрібна */}
              <img
                src={productImageUrl(image.storagePath, 600)}
                alt={`${colorName}, фото ${index + 1}`}
                style={{ width: 140, height: 140, objectFit: 'cover', border: '1px solid #ddd' }}
              />
              <figcaption style={{ display: 'flex', gap: 4, alignItems: 'center', marginTop: 4 }}>
                {index === 0 && <small style={{ marginRight: 'auto' }}>Прев&apos;ю</small>}
                <button
                  type="button"
                  onClick={() => move(index, -1)}
                  disabled={busy || index === 0}
                  aria-label="Перемістити раніше"
                  style={{ marginLeft: index === 0 ? undefined : 'auto' }}
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => move(index, 1)}
                  disabled={busy || index === images.length - 1}
                  aria-label="Перемістити пізніше"
                >
                  ↓
                </button>
                <button type="button" onClick={() => remove(image, index)} disabled={busy}>
                  Видалити
                </button>
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {hasVariants && (
        <label style={{ display: 'inline-flex', flexDirection: 'column', gap: 4 }}>
          Додати фото (JPEG, PNG, WebP, до 25 МБ — фото буде зменшено автоматично)
          <input
            type="file"
            multiple
            accept={ACCEPTED_IMAGE_TYPES.join(',')}
            onChange={handleFiles}
            disabled={busy || images.length >= MAX_IMAGES_PER_COLOR}
          />
        </label>
      )}

      <div aria-live="polite" style={{ minHeight: '1.5em', marginTop: 4 }}>
        {progress && <span>{progress}</span>}
        {!progress && busy && <span>Зберігаємо…</span>}
        {error && <span style={{ color: '#c00' }}>{error}</span>}
        {failures.length > 0 && (
          <div style={{ color: '#c00' }}>
            Не завантажено:
            <ul style={{ margin: '4px 0 0', paddingLeft: 20 }}>
              {failures.map((failure) => (
                <li key={failure}>{failure}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
