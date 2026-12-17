// Зменшення перед відправкою: оригінали з камери чи стоків — 5–15 МБ, а ліміт запиту
// на Vercel ~4,5 МБ. Сервер однаково робить 600 і 1600, тож 2400 — із запасом.
// createImageBitmap враховує EXIF-орієнтацію; canvas метадані не переносить (GPS теж)
export async function downscaleImage(file: File, maxSide = 2400): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const width = Math.round(bitmap.width * scale)
  const height = Math.round(bitmap.height * scale)

  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas недоступний')
  // JPEG без прозорості: прозорий фон PNG інакше став би чорним
  context.fillStyle = '#fff'
  context.fillRect(0, 0, width, height)
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })
}
