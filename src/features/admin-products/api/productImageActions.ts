'use server'

import { randomUUID } from 'node:crypto'

import sharp from 'sharp'
import { z } from 'zod'

import { requireAdmin, type AdminContext } from '@/shared/lib/auth/requireAdmin'

import { MAX_IMAGE_FILE_BYTES, MAX_IMAGES_PER_COLOR, type ImageActionResult } from '../model/productImages'
import { revalidateVariantPaths } from './revalidateVariantPaths'

// Фото товару: завантаження, видалення, порядок. Записи в product_images — лише через функції
// 0023 (вони тримають позиції без дірок), файли — у bucket product-images.
// requireAdmin() — заради зрозумілої помилки; rpc і Storage однаково перевіряють is_admin()

const BUCKET = 'product-images'
const SIZES = [600, 1600] as const

const NO_ADMIN: ImageActionResult = { kind: 'error', message: 'Немає прав адміністратора.' }

// toLowerCase обов'язковий: guid() пропускає й великі літери, а check на storage_path і
// starts_with у admin_add_product_image чекають малі — інакше незрозумілий invalid_path
const id = z.guid().toLowerCase()

function filesOf(path: string): string[] {
  return SIZES.map((size) => `${path}-${size}.webp`)
}

// --- Завантаження: один файл за виклик ---

const UPLOAD_ERRORS: Record<string, string> = {
  not_admin: 'Немає прав адміністратора.',
  too_many_images: `У кольору вже ${MAX_IMAGES_PER_COLOR} фото.`,
  color_not_in_product: 'У товару немає варіантів цього кольору.',
}

export async function uploadProductImage(formData: FormData): Promise<ImageActionResult> {
  const admin = await requireAdmin()
  if (!admin) return NO_ADMIN

  const parsed = z
    .object({ productId: id, colorId: id })
    .safeParse({ productId: formData.get('productId'), colorId: formData.get('colorId') })
  if (!parsed.success) return { kind: 'error', message: 'Некоректні дані.' }
  const { productId, colorId } = parsed.data

  const file = formData.get('file')
  if (!(file instanceof File) || file.size === 0) {
    return { kind: 'error', message: 'Файл не вибрано.' }
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    return { kind: 'error', message: 'Файл завеликий (до 4 МБ).' }
  }

  // Формат — за вмістом, а не за file.type: тип надсилає браузер, і його легко підробити
  const input = Buffer.from(await file.arrayBuffer())
  let format: string | undefined
  try {
    format = (await sharp(input).metadata()).format
  } catch {
    return { kind: 'error', message: 'Файл не є зображенням.' }
  }
  if (!format || !['jpeg', 'png', 'webp'].includes(format)) {
    return { kind: 'error', message: 'Підтримуються JPEG, PNG і WebP.' }
  }

  // rotate() — до того, як метадані зітруться: повертає фото за EXIF-орієнтацією, інакше
  // фото з телефона ляже боком. Метадані (зокрема GPS) у вихідний файл sharp не переносить
  let buffers: Buffer[]
  try {
    buffers = await Promise.all(
      SIZES.map((size) =>
        sharp(input)
          .rotate()
          .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 80 })
          .toBuffer(),
      ),
    )
  } catch (error) {
    console.error('uploadProductImage: processing failed', error)
    return { kind: 'error', message: 'Не вдалося обробити зображення.' }
  }

  // Ім'я — uuid: файл ніколи не перезаписується, тож кеш на рік безпечний
  const path = `products/${productId}/${colorId}/${randomUUID()}`
  const paths = filesOf(path)

  const uploaded: string[] = []
  for (const [index, filePath] of paths.entries()) {
    const { error } = await admin.supabase.storage.from(BUCKET).upload(filePath, buffers[index], {
      contentType: 'image/webp',
      cacheControl: '31536000',
      upsert: false,
    })
    if (error) {
      console.error('uploadProductImage: storage upload failed', error)
      if (uploaded.length > 0) await removeFiles(admin.supabase, uploaded)
      return { kind: 'error', message: 'Не вдалося завантажити файл у сховище.' }
    }
    uploaded.push(filePath)
  }

  const { error } = await admin.supabase.rpc('admin_add_product_image', {
    p_product_id: productId,
    p_color_id: colorId,
    p_storage_path: path,
  })
  if (error) {
    // Рядка в базі немає — щойно завантажені файли нікому не потрібні
    await removeFiles(admin.supabase, uploaded)
    if (Object.hasOwn(UPLOAD_ERRORS, error.message)) {
      return { kind: 'error', message: UPLOAD_ERRORS[error.message] }
    }
    // invalid_path сюди теж: це наш баг, а не помилка адміна
    console.error('uploadProductImage: rpc failed', error)
    return { kind: 'error', message: 'Не вдалося зберегти фото. Спробуйте ще раз.' }
  }

  revalidateVariantPaths(productId)
  return { kind: 'ok' }
}

// Прибирання файлів. Не вийшло — лише лог: на результат для адміна це не впливає
async function removeFiles(supabase: AdminContext['supabase'], paths: string[]) {
  const { data, error } = await supabase.storage.from(BUCKET).remove(paths)
  // remove без помилки, але з меншим data — файли не видалились (наприклад, бракує політики select)
  if (error || (data?.length ?? 0) !== paths.length) {
    console.error('productImages: failed to remove files', { paths, error, removed: data?.length ?? 0 })
  }
}

// --- Видалення ---

export async function deleteProductImage(productId: string, imageId: string): Promise<ImageActionResult> {
  const admin = await requireAdmin()
  if (!admin) return NO_ADMIN

  const parsed = z.object({ productId: id, imageId: id }).safeParse({ productId, imageId })
  if (!parsed.success) return { kind: 'error', message: 'Некоректні дані.' }

  const { data, error } = await admin.supabase.rpc('admin_delete_product_image', {
    p_image_id: parsed.data.imageId,
  })
  if (error) {
    if (error.message === 'image_not_found') return { kind: 'error', message: 'Фото вже видалено.' }
    if (error.message === 'not_admin') return NO_ADMIN
    console.error('deleteProductImage: rpc failed', error)
    return { kind: 'error', message: 'Не вдалося видалити фото. Спробуйте ще раз.' }
  }

  // Рядок у базі вже прибрано, і для адміна фото зникло; файли — слідом, збій лише в лог
  await removeFiles(admin.supabase, filesOf(data as string))

  revalidateVariantPaths(parsed.data.productId)
  return { kind: 'ok' }
}

// --- Порядок ---

export async function reorderProductImages(
  productId: string,
  colorId: string,
  imageIds: string[],
): Promise<ImageActionResult> {
  const admin = await requireAdmin()
  if (!admin) return NO_ADMIN

  const parsed = z
    .object({ productId: id, colorId: id, imageIds: z.array(id).max(MAX_IMAGES_PER_COLOR) })
    .safeParse({ productId, colorId, imageIds })
  if (!parsed.success) return { kind: 'error', message: 'Некоректні дані.' }

  const { error } = await admin.supabase.rpc('admin_reorder_product_images', {
    p_product_id: parsed.data.productId,
    p_color_id: parsed.data.colorId,
    p_image_ids: parsed.data.imageIds,
  })
  if (error) {
    // З нашого UI це буває лише тоді, коли фото змінились в іншій вкладці
    if (error.message === 'invalid_order') {
      return { kind: 'error', message: 'Фото змінились в іншій вкладці. Оновіть сторінку.' }
    }
    if (error.message === 'not_admin') return NO_ADMIN
    console.error('reorderProductImages: rpc failed', error)
    return { kind: 'error', message: 'Не вдалося змінити порядок. Спробуйте ще раз.' }
  }

  revalidateVariantPaths(parsed.data.productId)
  return { kind: 'ok' }
}
