import { getSupabaseClient } from './supabase.ts'

const MARKETPLACE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
const MAX_MARKETPLACE_SOURCE_SIZE = 12 * 1024 * 1024

export function getMarketplaceMediaPublicUrl(storagePath?: string | null) {
  if (!storagePath) return null
  return getSupabaseClient().storage.from('marketplace-media').getPublicUrl(storagePath).data.publicUrl
}

export async function prepareMarketplaceImage(file: File, maxSide = 1800): Promise<File> {
  if (!MARKETPLACE_IMAGE_TYPES.includes(file.type as typeof MARKETPLACE_IMAGE_TYPES[number])) {
    throw new Error('MARKETPLACE_IMAGE_TYPE_INVALID')
  }
  if (file.size > MAX_MARKETPLACE_SOURCE_SIZE) {
    throw new Error('MARKETPLACE_IMAGE_TOO_LARGE')
  }

  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))

    const context = canvas.getContext('2d')
    if (!context) throw new Error('MARKETPLACE_IMAGE_PROCESS_FAILED')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (value) => value ? resolve(value) : reject(new Error('MARKETPLACE_IMAGE_PROCESS_FAILED')),
        'image/webp',
        0.82,
      )
    })

    return new File([blob], `${crypto.randomUUID()}.webp`, { type: 'image/webp' })
  } finally {
    bitmap.close()
  }
}
