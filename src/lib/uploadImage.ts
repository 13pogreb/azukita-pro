import type { SupabaseClient } from '@supabase/supabase-js'

// Отдельные бакеты для каждого типа картинок, чтобы они никогда не пересекались
export type ImageBucket = 'avatars' | 'portfolio' | 'promos'

function resolveExtension(file: File): string {
  const parts = file.name.split('.')
  const ext = parts.length > 1 ? parts.pop()?.toLowerCase() : undefined
  return ext && /^[a-z0-9]{1,5}$/.test(ext) ? ext : 'jpg'
}

function resolveImageMimeType(file: File, ext: string): string {
  if (file.type && file.type !== 'application/octet-stream') return file.type

  switch (ext) {
    case 'png':
      return 'image/png'
    case 'webp':
      return 'image/webp'
    case 'gif':
      return 'image/gif'
    case 'avif':
      return 'image/avif'
    case 'svg':
      return 'image/svg+xml'
    default:
      return 'image/jpeg'
  }
}

function isHeic(file: File): boolean {
  const type = file.type.toLowerCase()
  if (type === 'image/heic' || type === 'image/heif') return true
  return /\.(heic|heif)$/i.test(file.name)
}

// Фото с iPhone (HEIC/HEIF) браузеры не показывают, поэтому перед загрузкой переводим их в JPEG
export async function toBrowserFriendly(file: File): Promise<File> {
  if (!isHeic(file)) return file
  const { default: heic2any } = await import('heic2any')
  const result = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.9 })
  const blob = Array.isArray(result) ? result[0] : result
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo'
  return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' })
}

function uniqueId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

/**
 * Загружает картинку в нужный бакет под уникальным именем и возвращает публичную ссылку.
 * folder — подпапка внутри бакета (например, id пользователя).
 * upsert: false — существующий файл никогда не перезаписывается.
 */
export async function uploadImage(
  supabase: SupabaseClient,
  bucket: ImageBucket,
  originalFile: File,
  folder?: string
): Promise<string> {
  const file = await toBrowserFriendly(originalFile)
  const ext = resolveExtension(file)
  const fileName = `${uniqueId()}.${ext}`
  const filePath = folder ? `${folder}/${fileName}` : fileName

  const { error } = await supabase.storage.from(bucket).upload(filePath, file, {
    contentType: resolveImageMimeType(file, ext),
    upsert: false,
  })
  if (error) throw error

  const { data } = supabase.storage.from(bucket).getPublicUrl(filePath)
  if (!data?.publicUrl) {
    throw new Error('Не удалось получить публичную ссылку на загруженный файл')
  }
  return data.publicUrl
}
