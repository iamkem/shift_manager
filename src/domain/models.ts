import type { BookingTrustState } from './trust.ts'
import type {
  WorkplaceCategory,
  WorkplaceMarketplaceStatus,
  WorkplaceTrustPresentation,
} from './workplace.ts'

export type UserRole = 'worker' | 'business' | 'admin'

export type JobType =
  | 'service'
  | 'kitchen_support'
  | 'event_setup'
  | 'event_staff'

export type ShiftStatus = 'draft' | 'open' | 'filled' | 'in_progress' | 'completed' | 'cancelled'

export type BookingStatus =
  | 'booked'
  | 'confirmed'
  | 'cancelled'
  | 'checked_in'
  | 'completed'
  | 'no_show'

export interface WorkerProfile {
  id: string
  displayName: string
  avatarUrl?: string
  school?: string
  skills: JobType[]
  completedShifts: number
  punctualityRate?: number
}

export interface Business {
  id: string
  name: string
  isVerified: boolean
  address: string
  contactName: string
  contactPhone: string
  category?: WorkplaceCategory
  shortDescription?: string
  latitude?: number
  longitude?: number
  facebookUrl?: string
  websiteUrl?: string
  marketplaceStatus?: WorkplaceMarketplaceStatus
  trustPresentation?: WorkplaceTrustPresentation
  avatarPath?: string
  coverPath?: string
}

export interface Shift {
  id: string
  businessId: string
  jobType: JobType
  title: string
  description: string
  startsAt: string
  endsAt: string
  slotsTotal: number
  payAmountVnd: number
  address: string
  latitude?: number
  longitude?: number
  locationNote?: string
  imagePath?: string
  requirements: string[]
  benefits: string[]
  status: ShiftStatus
}

export interface ShiftBooking {
  id: string
  shiftId: string
  workerId: string
  status: BookingStatus
  bookedAt: string
  confirmedAt?: string
  checkedInAt?: string
  checkedOutAt?: string
  cancelledAt?: string
  cancellationSource?: 'worker' | 'business' | 'admin'
  isLateCancellation?: boolean
  noShowAt?: string
  trust?: BookingTrustState
}
