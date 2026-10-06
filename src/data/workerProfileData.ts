import {
  mapBusinessWorkerProfile,
  mapMyWorkerProfile,
  type BusinessWorkerProfile,
  type BusinessWorkerProfileRow,
  type MyWorkerProfile,
  type MyWorkerProfileRow,
  type WorkerProfileValues,
} from '../domain/workerProfile.ts'
import { prepareMarketplaceImage } from '../lib/marketplaceMedia.ts'
import { getSupabaseClient } from '../lib/supabase.ts'

function firstRow<T>(data: unknown): T | null {
  if (!Array.isArray(data)) return null
  return (data[0] as T | undefined) ?? null
}

export async function fetchMyWorkerProfile(): Promise<MyWorkerProfile> {
  const { data, error } = await getSupabaseClient().rpc('get_my_worker_profile')
  if (error) throw new Error(error.message)

  const row = firstRow<MyWorkerProfileRow>(data)
  if (!row) throw new Error('WORKER_PROFILE_NOT_FOUND')
  return mapMyWorkerProfile(row)
}

export async function saveMyWorkerProfile(values: WorkerProfileValues): Promise<void> {
  const { error } = await getSupabaseClient().rpc('save_my_worker_profile', {
    p_bio: values.bio.trim() || null,
    p_school: values.school.trim() || null,
    p_show_school: values.showSchool,
    p_skills: values.skills,
  })
  if (error) throw new Error(error.message)
}

export async function fetchWorkerProfileForBusiness(
  businessId: string,
  workerId: string,
): Promise<BusinessWorkerProfile> {
  const { data, error } = await getSupabaseClient().rpc('get_worker_profile_for_business', {
    p_business_id: businessId,
    p_worker_id: workerId,
  })
  if (error) throw new Error(error.message)
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('WORKER_PROFILE_NOT_FOUND')
  }
  return mapBusinessWorkerProfile(data as BusinessWorkerProfileRow)
}

export async function createWorkerAvatarSignedUrl(storagePath: string) {
  const { data, error } = await getSupabaseClient()
    .storage
    .from('worker-media')
    .createSignedUrl(storagePath, 15 * 60)

  if (error) throw new Error(error.message)
  if (!data?.signedUrl) throw new Error('WORKER_AVATAR_URL_UNAVAILABLE')
  return data.signedUrl
}

export async function uploadWorkerAvatar(rawFile: File) {
  const client = getSupabaseClient()
  const prepared = await client.rpc('prepare_worker_avatar_upload')
  if (prepared.error) throw new Error(prepared.error.message)
  if (typeof prepared.data !== 'string' || !prepared.data) {
    throw new Error('WORKER_AVATAR_PREPARE_FAILED')
  }

  const storagePath = prepared.data
  const file = await prepareMarketplaceImage(rawFile, 1200)
  const storage = client.storage.from('worker-media')
  let uploaded = false
  let finalized = false

  try {
    const upload = await storage.upload(storagePath, file, {
      contentType: 'image/webp',
      upsert: false,
    })
    if (upload.error) throw new Error(upload.error.message)
    uploaded = true

    const result = await client.rpc('finalize_worker_avatar_upload', {
      p_storage_path: storagePath,
    })
    if (result.error) throw new Error(result.error.message)
    finalized = true

    const previousPath = typeof result.data === 'string' && result.data ? result.data : null
    if (previousPath && previousPath !== storagePath) {
      const cleanup = await storage.remove([previousPath])
      if (cleanup.error) throw new Error('WORKER_AVATAR_CLEANUP_FAILED')
    }

    return storagePath
  } catch (error) {
    if (!finalized && uploaded) {
      await storage.remove([storagePath]).catch(() => undefined)
    }
    throw error
  }
}

export async function clearWorkerAvatar() {
  const client = getSupabaseClient()
  const { data, error } = await client.rpc('clear_worker_avatar')
  if (error) throw new Error(error.message)

  if (typeof data === 'string' && data) {
    const cleanup = await client.storage.from('worker-media').remove([data])
    if (cleanup.error) throw new Error('WORKER_AVATAR_CLEANUP_FAILED')
  }
}

export function getWorkerProfileErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)

  if (message.includes('BUSINESS_ACCESS_DENIED')) return 'Bạn không có quyền xem hồ sơ người làm này.'
  if (message.includes('WORKER_PROFILE_NOT_FOUND')) return 'Chưa tìm thấy hồ sơ người làm.'
  if (message.includes('WORKER_AVATAR_PATH_INVALID')) return 'Ảnh đại diện chưa hợp lệ. Hãy chọn lại ảnh.'
  if (message.includes('WORKER_AVATAR_UPLOAD_NOT_FOUND')) return 'Ảnh chưa tải lên xong. Hãy thử lại.'
  if (message.includes('MEDIA_UPLOAD_RATE_LIMIT')) return 'Bạn vừa tải ảnh lên quá nhanh. Hãy chờ một chút rồi thử lại.'
  if (message.includes('MEDIA_UPLOAD_EXPIRED') || message.includes('MEDIA_UPLOAD_NOT_PREPARED')) {
    return 'Phiên tải ảnh đã hết hạn. Hãy chọn lại ảnh.'
  }
  if (message.includes('WORKER_AVATAR_CLEANUP_FAILED')) return 'Ảnh đã cập nhật nhưng chưa dọn được ảnh cũ.'
  if (message.includes('MARKETPLACE_IMAGE_TYPE_INVALID')) return 'Chọn ảnh JPG, PNG hoặc WebP.'
  if (message.includes('MARKETPLACE_IMAGE_TOO_LARGE')) return 'Ảnh quá lớn. Hãy chọn ảnh dưới 12 MB.'

  return 'Chưa thể cập nhật hồ sơ lúc này. Vui lòng thử lại.'
}
