import type { BookingStatus, JobType } from './models.ts'

export interface MyWorkerProfile {
  id: string
  displayName: string
  avatarPath?: string
  bio?: string
  school?: string
  showSchool: boolean
  skills: JobType[]
  completedShifts: number
  punctualityRate?: number
}

export interface WorkerProfileValues {
  bio: string
  school: string
  showSchool: boolean
  skills: JobType[]
}

export interface WorkerRelationshipHistoryItem {
  shiftId: string
  title: string
  startsAt: string
  bookingStatus: BookingStatus
}

export interface BusinessWorkerProfile {
  id: string
  displayName: string
  avatarPath?: string
  bio?: string
  school?: string
  skills: JobType[]
  hasRelationship: boolean
  completedShifts?: number
  recentLateCancellations?: number
  recentNoShows?: number
  workplaceHistory: WorkerRelationshipHistoryItem[]
}

export interface MyWorkerProfileRow {
  worker_id: string
  display_name: string
  avatar_path: string | null
  bio: string | null
  school: string | null
  show_school: boolean
  skills: JobType[] | null
  completed_shifts: number
  punctuality_rate: number | null
}

export interface BusinessWorkerProfileRow {
  worker_id: string
  display_name: string
  avatar_path: string | null
  bio: string | null
  school: string | null
  skills: JobType[] | null
  has_relationship: boolean
  completed_shifts: number | null
  recent_late_cancellations: number | null
  recent_no_shows: number | null
  workplace_history: unknown
}

function optionalText(value: string | null | undefined) {
  const normalized = value?.trim()
  return normalized ? normalized : undefined
}

function normalizeHistory(value: unknown): WorkerRelationshipHistoryItem[] {
  if (!Array.isArray(value)) return []

  return value.flatMap((item): WorkerRelationshipHistoryItem[] => {
    if (!item || typeof item !== 'object') return []
    const row = item as Record<string, unknown>
    if (
      typeof row.shift_id !== 'string'
      || typeof row.title !== 'string'
      || typeof row.starts_at !== 'string'
      || typeof row.booking_status !== 'string'
    ) {
      return []
    }

    return [{
      shiftId: row.shift_id,
      title: row.title,
      startsAt: row.starts_at,
      bookingStatus: row.booking_status as BookingStatus,
    }]
  })
}

export function mapMyWorkerProfile(row: MyWorkerProfileRow): MyWorkerProfile {
  return {
    id: row.worker_id,
    displayName: row.display_name,
    avatarPath: optionalText(row.avatar_path),
    bio: optionalText(row.bio),
    school: optionalText(row.school),
    showSchool: row.show_school,
    skills: Array.isArray(row.skills) ? row.skills : [],
    completedShifts: Number(row.completed_shifts ?? 0),
    punctualityRate: row.punctuality_rate == null ? undefined : Number(row.punctuality_rate),
  }
}

export function mapBusinessWorkerProfile(row: BusinessWorkerProfileRow): BusinessWorkerProfile {
  const hasRelationship = row.has_relationship === true

  return {
    id: row.worker_id,
    displayName: row.display_name,
    avatarPath: optionalText(row.avatar_path),
    bio: optionalText(row.bio),
    school: optionalText(row.school),
    skills: Array.isArray(row.skills) ? row.skills : [],
    hasRelationship,
    completedShifts: hasRelationship && row.completed_shifts != null
      ? Number(row.completed_shifts)
      : undefined,
    recentLateCancellations: hasRelationship && row.recent_late_cancellations != null
      ? Number(row.recent_late_cancellations)
      : undefined,
    recentNoShows: hasRelationship && row.recent_no_shows != null
      ? Number(row.recent_no_shows)
      : undefined,
    workplaceHistory: hasRelationship ? normalizeHistory(row.workplace_history) : [],
  }
}

export function getWorkerReliabilityCopy(profile: BusinessWorkerProfile) {
  if (!profile.hasRelationship) return null

  const recentNoShows = profile.recentNoShows ?? 0
  const recentLateCancellations = profile.recentLateCancellations ?? 0

  if (recentNoShows === 0 && recentLateCancellations === 0) {
    return 'Không có vắng mặt hoặc huỷ sát giờ gần đây'
  }
  if (recentNoShows > 0) {
    return `${recentNoShows} lần vắng mặt trong 90 ngày gần đây`
  }
  return `${recentLateCancellations} lần huỷ sát giờ trong 90 ngày gần đây`
}
