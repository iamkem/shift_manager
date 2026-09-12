import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AdminBusinessVerificationCase } from './components/AdminBusinessVerificationCase.tsx'
import { AdminBusinessVerificationList } from './components/AdminBusinessVerificationList.tsx'
import { AdminMfaGate } from './components/AdminMfaGate.tsx'
import { AttendanceActionModal } from './components/AttendanceActionModal.tsx'
import { AuthModal } from './components/AuthModal.tsx'
import { BookingModal } from './components/BookingModal.tsx'
import { BusinessCompletionModal } from './components/BusinessCompletionModal.tsx'
import { BusinessCreateModal } from './components/BusinessCreateModal.tsx'
import { BusinessDashboard } from './components/BusinessDashboard.tsx'
import { BusinessInviteModal } from './components/BusinessInviteModal.tsx'
import { BusinessOnboarding } from './components/BusinessOnboarding.tsx'
import { BusinessRoster } from './components/BusinessRoster.tsx'
import { BusinessShiftEditor } from './components/BusinessShiftEditor.tsx'
import { BusinessTeamActionModal, type BusinessTeamAction } from './components/BusinessTeamActionModal.tsx'
import { BusinessTeamPanel } from './components/BusinessTeamPanel.tsx'
import { BusinessVerificationForm } from './components/BusinessVerificationForm.tsx'
import { BusinessVerificationPanel } from './components/BusinessVerificationPanel.tsx'
import { CancellationModal } from './components/CancellationModal.tsx'
import { NoShowModal } from './components/NoShowModal.tsx'
import { PhoneVerificationModal } from './components/PhoneVerificationModal.tsx'
import { ReportModal } from './components/ReportModal.tsx'
import { ReviewModal } from './components/ReviewModal.tsx'
import { ShiftCard } from './components/ShiftCard.tsx'
import {
  cancelBusinessShift,
  completeBusinessBooking,
  fetchBusinessRoster,
  fetchBusinessShifts,
  fetchMyBusinesses,
  getBusinessErrorMessage,
  markBusinessNoShow,
  saveBusinessShift,
  type BusinessMembership,
  type BusinessRosterItem,
  type BusinessShiftSummary,
} from './data/businessData.ts'
import { trackAnalyticsEventBestEffort } from './data/analyticsData.ts'
import {
  createAdminEvidencePreview,
  createAdminVerificationFlag,
  fetchAdminContext,
  fetchAdminVerificationCase,
  fetchAdminVerificationCases,
  getAdminVerificationErrorMessage,
  putAdminVerificationUnderReview,
  rejectAdminVerification,
  reopenAdminVerification,
  requestAdminVerificationInfo,
  resolveAdminVerificationFlag,
  revokeAdminVerification,
  setAdminVerificationCheck,
  verifyAdminVerification,
} from './data/adminVerificationData.ts'
import {
  acceptBusinessInvite,
  createBusiness,
  fetchBusinessPendingInvites,
  fetchBusinessTeam,
  fetchMyBusinessInvites,
  getBusinessOnboardingErrorMessage,
  inviteBusinessManager,
  removeBusinessManager,
  revokeBusinessInvite,
  type BusinessIncomingInvite,
  type BusinessPendingInvite,
  type BusinessTeamMember,
} from './data/businessOnboardingData.ts'
import {
  createBusinessVerificationEvidencePreview,
  ensureAndFetchBusinessVerificationContext,
  fetchBusinessVerificationContext,
  getBusinessVerificationErrorMessage,
  removeUnsubmittedBusinessVerificationEvidence,
  submitBusinessVerification,
  uploadBusinessVerificationEvidence,
  type BusinessVerificationContext,
  type BusinessVerificationEvidence,
} from './data/businessVerificationData.ts'
import {
  getCurrentPhoneVerificationState,
} from './data/phoneVerificationData.ts'
import {
  bookShift,
  cancelWorkerBooking,
  checkInBooking,
  checkOutBooking,
  confirmBooking,
  fetchMyBookings,
  fetchOpenShifts,
  getAttendanceErrorMessage,
  getBookingErrorMessage,
  getCancellationErrorMessage,
  type MyBookingItem,
  type ShiftFeedItem,
} from './data/supabaseData.ts'
import {
  createBookingReport,
  getTrustErrorMessage,
  saveBookingReview,
} from './data/trustData.ts'
import {
  getBookingCtaAnalyticsEvent,
  resolveRouteAnalyticsEvent,
} from './domain/analytics.ts'
import type {
  AdminVerificationAction,
  AdminVerificationCaseDetail,
  AdminVerificationListItem,
  VerificationCheckKey,
  VerificationCheckStatus,
  VerificationFlagSeverity,
} from './domain/adminVerification.ts'
import { getWorkerShiftAction } from './domain/attendance.ts'
import { getBookingGuard } from './domain/booking.ts'
import { getWorkerCancellationState } from './domain/cancellation.ts'
import {
  filterBusinessOperatorMemberships,
  getBusinessCapabilities,
  type BusinessCreateValues,
} from './domain/businessOnboarding.ts'
import type {
  BusinessVerificationFormValues,
  VerificationEvidenceKind,
} from './domain/businessVerification.ts'
import {
  toShiftMutationInput,
  type BusinessShiftFormValues,
} from './domain/businessShiftForm.ts'
import type { JobType, ShiftBooking } from './domain/models.ts'
import {
  getPhoneRequiredActionLabel,
  isPhoneVerificationRequiredError,
  PHONE_ONBOARDING_STORAGE_KEY,
  shouldResumePhoneOnboarding,
  type PhoneGatedAction,
} from './domain/phoneVerification.ts'
import {
  getTrustActionState,
  type BookingReviewState,
  type ReviewSentiment,
  type TrustSide,
} from './domain/trust.ts'
import {
  formatDuration,
  formatShiftDate,
  formatShiftTimeRange,
  formatVnd,
  jobTypeLabels,
} from './domain/presentation.ts'
import { getSupabaseClient, type AppSession } from './lib/supabase.ts'

type ShiftFilter = 'all' | JobType

interface TrustTarget {
  side: TrustSide
  bookingId: string
  subjectName: string
  shiftTitle: string
  review?: BookingReviewState
}

const filters: Array<{ value: ShiftFilter; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'service', label: 'Phục vụ' },
  { value: 'kitchen_support', label: 'Phụ bếp' },
  { value: 'event_setup', label: 'Setup' },
  { value: 'event_staff', label: 'Sự kiện' },
]

const bookingStatusLabels: Record<ShiftBooking['status'], string> = {
  booked: 'Đã đặt',
  confirmed: 'Đã xác nhận',
  cancelled: 'Đã huỷ',
  checked_in: 'Đã check-in',
  completed: 'Hoàn thành',
  no_show: 'Vắng mặt',
}

function getBookingStatusLabel(booking: ShiftBooking) {
  if (booking.checkedOutAt) return 'Đã check-out'
  if (booking.status === 'cancelled' && booking.cancellationSource === 'worker' && booking.isLateCancellation) {
    return 'Huỷ sát giờ'
  }
  return bookingStatusLabels[booking.status]
}

function usePathname() {
  const [pathname, setPathname] = useState(() => window.location.pathname)

  useEffect(() => {
    const handlePopState = () => setPathname(window.location.pathname)
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  function navigate(path: string) {
    if (path === pathname) return
    window.history.pushState({}, '', path)
    setPathname(path)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return { pathname, navigate }
}

function AdminVerificationArea({
  pathname,
  navigate,
  onVerificationChanged,
}: {
  pathname: string
  navigate: (path: string) => void
  onVerificationChanged: () => void
}) {
  const detailMatch = pathname.match(/^\/admin\/businesses\/([^/]+)$/)
  const caseId = detailMatch?.[1] ?? null
  const [items, setItems] = useState<AdminVerificationListItem[]>([])
  const [detail, setDetail] = useState<AdminVerificationCaseDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [mutationError, setMutationError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submittingCheckKey, setSubmittingCheckKey] = useState<VerificationCheckKey | null>(null)
  const [previewingEvidenceId, setPreviewingEvidenceId] = useState<string | null>(null)

  const refreshList = useCallback(async () => {
    setLoading(true)
    setErrorMessage(null)
    try {
      setItems(await fetchAdminVerificationCases())
    } catch (error) {
      setErrorMessage(getAdminVerificationErrorMessage(error))
    } finally {
      setLoading(false)
    }
  }, [])

  const refreshDetail = useCallback(async (targetCaseId: string) => {
    setLoading(true)
    setErrorMessage(null)
    try {
      setDetail(await fetchAdminVerificationCase(targetCaseId))
    } catch (error) {
      setDetail(null)
      setErrorMessage(getAdminVerificationErrorMessage(error))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    setMutationError(null)
    if (caseId) void refreshDetail(caseId)
    else void refreshList()
  }, [caseId, refreshDetail, refreshList])

  async function handleCheck(
    key: VerificationCheckKey,
    status: Exclude<VerificationCheckStatus, 'pending'>,
    note: string,
  ) {
    if (!caseId) return
    setSubmittingCheckKey(key)
    setMutationError(null)
    try {
      await setAdminVerificationCheck(caseId, key, status, note)
      await refreshDetail(caseId)
    } catch (error) {
      setMutationError(getAdminVerificationErrorMessage(error))
    } finally {
      setSubmittingCheckKey(null)
    }
  }

  async function handleCreateFlag(flagType: string, severity: VerificationFlagSeverity, note: string) {
    if (!caseId) return
    setSubmitting(true)
    setMutationError(null)
    try {
      await createAdminVerificationFlag(caseId, flagType, severity, note)
      await refreshDetail(caseId)
    } catch (error) {
      setMutationError(getAdminVerificationErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleResolveFlag(flagId: string, note: string) {
    if (!caseId) return
    setSubmitting(true)
    setMutationError(null)
    try {
      await resolveAdminVerificationFlag(flagId, note)
      await refreshDetail(caseId)
    } catch (error) {
      setMutationError(getAdminVerificationErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDecision(action: AdminVerificationAction, note: string) {
    if (!caseId) return
    setSubmitting(true)
    setMutationError(null)
    try {
      if (action === 'request_info') await requestAdminVerificationInfo(caseId, note)
      if (action === 'reject') await rejectAdminVerification(caseId, note)
      if (action === 'verify') await verifyAdminVerification(caseId, note)
      if (action === 'under_review') await putAdminVerificationUnderReview(caseId, note)
      if (action === 'revoke') await revokeAdminVerification(caseId, note)
      if (action === 'reopen') await reopenAdminVerification(caseId, note)
      await Promise.all([refreshDetail(caseId), refreshList()])
      onVerificationChanged()
    } catch (error) {
      setMutationError(getAdminVerificationErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  async function handlePreviewEvidence(evidenceId: string, storagePath: string) {
    setPreviewingEvidenceId(evidenceId)
    setMutationError(null)
    try {
      const signedUrl = await createAdminEvidencePreview(storagePath)
      const preview = window.open(signedUrl, '_blank', 'noopener,noreferrer')
      if (preview) preview.opener = null
    } catch (error) {
      setMutationError(getAdminVerificationErrorMessage(error))
    } finally {
      setPreviewingEvidenceId(null)
    }
  }

  if (!caseId) {
    return (
      <AdminBusinessVerificationList
        items={items}
        loading={loading}
        errorMessage={errorMessage}
        onOpen={(id) => navigate(`/admin/businesses/${id}`)}
        onRetry={() => void refreshList()}
      />
    )
  }

  if (loading && !detail) {
    return <main className="page-container empty-state"><p className="eyebrow">Hồ sơ xác minh</p><h1>Đang tải hồ sơ…</h1></main>
  }

  if (!detail) {
    return (
      <main className="page-container empty-state">
        <p className="eyebrow">Hồ sơ xác minh</p>
        <h1>Chưa mở được hồ sơ.</h1>
        <p>{errorMessage}</p>
        <button className="secondary-button" type="button" onClick={() => navigate('/admin/businesses')}>Về danh sách</button>
      </main>
    )
  }

  return (
    <AdminBusinessVerificationCase
      detail={detail}
      mutationError={mutationError ?? errorMessage}
      submitting={submitting}
      submittingCheckKey={submittingCheckKey}
      previewingEvidenceId={previewingEvidenceId}
      onBack={() => navigate('/admin/businesses')}
      onPreviewEvidence={(evidenceId, path) => void handlePreviewEvidence(evidenceId, path)}
      onSaveCheck={(key, status, note) => void handleCheck(key, status, note)}
      onCreateFlag={(flagType, severity, note) => void handleCreateFlag(flagType, severity, note)}
      onResolveFlag={(flagId, note) => void handleResolveFlag(flagId, note)}
      onDecision={(action, note) => void handleDecision(action, note)}
    />
  )
}

export function App() {
  const { pathname, navigate } = usePathname()
  const analyticsRouteKeyRef = useRef<string | null>(null)
  const [feedItems, setFeedItems] = useState<ShiftFeedItem[]>([])
  const [myBookings, setMyBookings] = useState<MyBookingItem[]>([])
  const [filter, setFilter] = useState<ShiftFilter>('all')
  const [session, setSession] = useState<AppSession | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [feedLoading, setFeedLoading] = useState(true)
  const [myBookingsLoading, setMyBookingsLoading] = useState(false)
  const [feedError, setFeedError] = useState<string | null>(null)
  const [myBookingsError, setMyBookingsError] = useState<string | null>(null)
  const [authOpen, setAuthOpen] = useState(false)
  const [phoneGateAction, setPhoneGateAction] = useState<PhoneGatedAction | null>(null)
  const [pendingBooking, setPendingBooking] = useState<ShiftFeedItem | null>(null)
  const [bookingItem, setBookingItem] = useState<ShiftFeedItem | null>(null)
  const [bookingSubmitting, setBookingSubmitting] = useState(false)
  const [bookingError, setBookingError] = useState<string | null>(null)
  const [attendanceItem, setAttendanceItem] = useState<MyBookingItem | null>(null)
  const [attendanceSubmitting, setAttendanceSubmitting] = useState(false)
  const [attendanceError, setAttendanceError] = useState<string | null>(null)
  const [businessMemberships, setBusinessMemberships] = useState<BusinessMembership[]>([])
  const [businessMembershipsLoading, setBusinessMembershipsLoading] = useState(false)
  const [selectedBusinessId, setSelectedBusinessId] = useState<string | null>(null)
  const [businessShifts, setBusinessShifts] = useState<BusinessShiftSummary[]>([])
  const [businessShiftsLoading, setBusinessShiftsLoading] = useState(false)
  const [businessShiftsError, setBusinessShiftsError] = useState<string | null>(null)
  const [businessRoster, setBusinessRoster] = useState<BusinessRosterItem[]>([])
  const [businessRosterLoading, setBusinessRosterLoading] = useState(false)
  const [businessRosterError, setBusinessRosterError] = useState<string | null>(null)
  const [businessCompletionItem, setBusinessCompletionItem] = useState<BusinessRosterItem | null>(null)
  const [businessCompletionSubmitting, setBusinessCompletionSubmitting] = useState(false)
  const [businessCompletionError, setBusinessCompletionError] = useState<string | null>(null)
  const [businessNoShowItem, setBusinessNoShowItem] = useState<BusinessRosterItem | null>(null)
  const [businessNoShowSubmitting, setBusinessNoShowSubmitting] = useState(false)
  const [businessNoShowError, setBusinessNoShowError] = useState<string | null>(null)
  const [workerCancellationItem, setWorkerCancellationItem] = useState<MyBookingItem | null>(null)
  const [workerCancellationSubmitting, setWorkerCancellationSubmitting] = useState(false)
  const [workerCancellationError, setWorkerCancellationError] = useState<string | null>(null)
  const [businessCancellationShift, setBusinessCancellationShift] = useState<BusinessShiftSummary | null>(null)
  const [businessCancellationSubmitting, setBusinessCancellationSubmitting] = useState(false)
  const [businessCancellationError, setBusinessCancellationError] = useState<string | null>(null)
  const [businessShiftEditorSubmitting, setBusinessShiftEditorSubmitting] = useState(false)
  const [businessShiftEditorError, setBusinessShiftEditorError] = useState<string | null>(null)
  const [incomingBusinessInvites, setIncomingBusinessInvites] = useState<BusinessIncomingInvite[]>([])
  const [incomingBusinessInvitesLoading, setIncomingBusinessInvitesLoading] = useState(false)
  const [incomingBusinessInvitesError, setIncomingBusinessInvitesError] = useState<string | null>(null)
  const [acceptingBusinessInviteId, setAcceptingBusinessInviteId] = useState<string | null>(null)
  const [businessCreateOpen, setBusinessCreateOpen] = useState(false)
  const [businessCreateSubmitting, setBusinessCreateSubmitting] = useState(false)
  const [businessCreateError, setBusinessCreateError] = useState<string | null>(null)
  const [businessTeam, setBusinessTeam] = useState<BusinessTeamMember[]>([])
  const [businessTeamLoading, setBusinessTeamLoading] = useState(false)
  const [businessTeamError, setBusinessTeamError] = useState<string | null>(null)
  const [businessPendingInvites, setBusinessPendingInvites] = useState<BusinessPendingInvite[]>([])
  const [businessInviteOpen, setBusinessInviteOpen] = useState(false)
  const [businessInviteSubmitting, setBusinessInviteSubmitting] = useState(false)
  const [businessInviteError, setBusinessInviteError] = useState<string | null>(null)
  const [businessTeamAction, setBusinessTeamAction] = useState<BusinessTeamAction | null>(null)
  const [businessTeamActionSubmitting, setBusinessTeamActionSubmitting] = useState(false)
  const [businessTeamActionError, setBusinessTeamActionError] = useState<string | null>(null)
  const [businessVerificationContext, setBusinessVerificationContext] = useState<BusinessVerificationContext | null>(null)
  const [businessVerificationLoading, setBusinessVerificationLoading] = useState(false)
  const [businessVerificationError, setBusinessVerificationError] = useState<string | null>(null)
  const [businessVerificationSubmitting, setBusinessVerificationSubmitting] = useState(false)
  const [businessVerificationUploading, setBusinessVerificationUploading] = useState(false)
  const [businessVerificationRemovingId, setBusinessVerificationRemovingId] = useState<string | null>(null)
  const [businessVerificationPreviewingId, setBusinessVerificationPreviewingId] = useState<string | null>(null)
  const [trustReviewTarget, setTrustReviewTarget] = useState<TrustTarget | null>(null)
  const [trustReviewSubmitting, setTrustReviewSubmitting] = useState(false)
  const [trustReviewError, setTrustReviewError] = useState<string | null>(null)
  const [trustReportTarget, setTrustReportTarget] = useState<TrustTarget | null>(null)
  const [trustReportSubmitting, setTrustReportSubmitting] = useState(false)
  const [trustReportError, setTrustReportError] = useState<string | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)

  const refreshFeed = useCallback(async () => {
    setFeedLoading(true)
    setFeedError(null)
    try {
      setFeedItems(await fetchOpenShifts())
    } catch {
      setFeedError('Chưa tải được danh sách ca. Vui lòng thử lại sau một chút.')
    } finally {
      setFeedLoading(false)
    }
  }, [])

  const refreshMyBookings = useCallback(async () => {
    setMyBookingsLoading(true)
    setMyBookingsError(null)
    try {
      setMyBookings(await fetchMyBookings())
    } catch {
      setMyBookingsError('Chưa tải được các ca bạn đã đặt.')
    } finally {
      setMyBookingsLoading(false)
    }
  }, [])

  const refreshBusinessMemberships = useCallback(async () => {
    setBusinessMembershipsLoading(true)
    try {
      const memberships = await fetchMyBusinesses()
      const operators = filterBusinessOperatorMemberships(memberships)
      setBusinessMemberships(memberships)
      setSelectedBusinessId((current) => {
        if (current && operators.some((membership) => membership.business.id === current)) {
          return current
        }
        return operators[0]?.business.id ?? null
      })
      return memberships
    } catch {
      setBusinessMemberships([])
      setSelectedBusinessId(null)
      return []
    } finally {
      setBusinessMembershipsLoading(false)
    }
  }, [])

  const refreshIncomingBusinessInvites = useCallback(async () => {
    setIncomingBusinessInvitesLoading(true)
    setIncomingBusinessInvitesError(null)
    try {
      setIncomingBusinessInvites(await fetchMyBusinessInvites())
    } catch (error) {
      setIncomingBusinessInvitesError(getBusinessOnboardingErrorMessage(error))
    } finally {
      setIncomingBusinessInvitesLoading(false)
    }
  }, [])

  const refreshBusinessTeamData = useCallback(async (businessId: string) => {
    setBusinessTeamLoading(true)
    setBusinessTeamError(null)
    try {
      const [team, pendingInvites] = await Promise.all([
        fetchBusinessTeam(businessId),
        fetchBusinessPendingInvites(businessId),
      ])
      setBusinessTeam(team)
      setBusinessPendingInvites(pendingInvites)
    } catch (error) {
      setBusinessTeam([])
      setBusinessPendingInvites([])
      setBusinessTeamError(getBusinessOnboardingErrorMessage(error))
    } finally {
      setBusinessTeamLoading(false)
    }
  }, [])

  const refreshBusinessVerification = useCallback(async (businessId: string) => {
    setBusinessVerificationLoading(true)
    setBusinessVerificationError(null)
    try {
      const context = await fetchBusinessVerificationContext(businessId)
      setBusinessVerificationContext(context)
      return context
    } catch (error) {
      setBusinessVerificationContext(null)
      setBusinessVerificationError(getBusinessVerificationErrorMessage(error))
      return null
    } finally {
      setBusinessVerificationLoading(false)
    }
  }, [])

  const refreshBusinessShifts = useCallback(async (businessId: string) => {
    setBusinessShiftsLoading(true)
    setBusinessShiftsError(null)
    try {
      setBusinessShifts(await fetchBusinessShifts(businessId))
    } catch (error) {
      setBusinessShiftsError(getBusinessErrorMessage(error))
    } finally {
      setBusinessShiftsLoading(false)
    }
  }, [])

  const refreshBusinessRoster = useCallback(async (shiftId: string) => {
    setBusinessRosterLoading(true)
    setBusinessRosterError(null)
    try {
      setBusinessRoster(await fetchBusinessRoster(shiftId))
    } catch (error) {
      setBusinessRosterError(getBusinessErrorMessage(error))
    } finally {
      setBusinessRosterLoading(false)
    }
  }, [])

  useEffect(() => {
    void refreshFeed()

    let subscription: { unsubscribe: () => void } | undefined

    try {
      const supabase = getSupabaseClient()
      void supabase.auth.getSession().then(({ data }) => {
        setSession(data.session)
        setAuthReady(true)
      })

      subscription = supabase.auth.onAuthStateChange((_event, nextSession) => {
        setSession(nextSession)
        setAuthReady(true)
      }).data.subscription
    } catch {
      setAuthReady(true)
      setFeedError('ShiftHuế chưa kết nối được lúc này. Vui lòng thử lại sau.')
      setFeedLoading(false)
    }

    return () => subscription?.unsubscribe()
  }, [refreshFeed])

  useEffect(() => {
    if (!session) return

    let markerUserId: string | null = null
    try {
      markerUserId = window.localStorage.getItem(PHONE_ONBOARDING_STORAGE_KEY)
    } catch {
      return
    }

    if (markerUserId !== session.user.id) return

    let active = true
    void getCurrentPhoneVerificationState()
      .then((state) => {
        if (!active) return

        if (state.verified) {
          try {
            window.localStorage.removeItem(PHONE_ONBOARDING_STORAGE_KEY)
          } catch {
            // Local persistence is only a UX resume aid.
          }
          return
        }

        if (shouldResumePhoneOnboarding(markerUserId, session.user.id, state.verified)) {
          setPhoneGateAction((current) => current ?? { kind: 'complete_signup_phone' })
        }
      })
      .catch(() => {
        // A transient Auth read must not bypass later server-side phone gates.
      })

    return () => {
      active = false
    }
  }, [session?.user.id])

  useEffect(() => {
    if (!session) {
      setIsAdmin(false)
      return
    }

    let active = true
    void fetchAdminContext()
      .then((context) => {
        if (active) setIsAdmin(context.isAdmin)
      })
      .catch(() => {
        if (active) setIsAdmin(false)
      })

    return () => {
      active = false
    }
  }, [session?.user.id])

  useEffect(() => {
    if (!session) {
      setPhoneGateAction(null)
      setMyBookings([])
      setBusinessMemberships([])
      setSelectedBusinessId(null)
      setBusinessShifts([])
      setBusinessRoster([])
      setIncomingBusinessInvites([])
      setBusinessTeam([])
      setBusinessPendingInvites([])
      return
    }

    void Promise.all([
      refreshMyBookings(),
      refreshBusinessMemberships(),
      refreshIncomingBusinessInvites(),
    ])
  }, [refreshBusinessMemberships, refreshIncomingBusinessInvites, refreshMyBookings, session])

  const isBusinessVerificationRoute = pathname === '/business/verification'
  const isBusinessCreateRoute = pathname === '/business/shifts/new'
  const businessEditMatch = pathname.match(/^\/business\/shifts\/([^/]+)\/edit$/)
  const businessRosterMatch = pathname.match(/^\/business\/shifts\/([^/]+)$/)
  const businessEditShiftId = businessEditMatch?.[1] ?? null
  const businessRosterShiftId = businessRosterMatch?.[1] ?? null
  const businessContextShiftId = businessEditShiftId ?? businessRosterShiftId

  const operatorMemberships = useMemo(
    () => filterBusinessOperatorMemberships(businessMemberships),
    [businessMemberships],
  )

  const selectedBusinessMembership = useMemo(
    () => operatorMemberships.find((membership) => membership.business.id === selectedBusinessId)
      ?? operatorMemberships[0],
    [operatorMemberships, selectedBusinessId],
  )

  const selectedBusinessCapabilities = useMemo(
    () => selectedBusinessMembership
      ? getBusinessCapabilities({
          memberRole: selectedBusinessMembership.memberRole,
          isVerified: selectedBusinessMembership.business.isVerified,
        })
      : null,
    [selectedBusinessMembership],
  )

  useEffect(() => {
    if (
      !session
      || !selectedBusinessId
      || !pathname.startsWith('/business')
      || !selectedBusinessCapabilities?.canOperate
    ) return
    void refreshBusinessShifts(selectedBusinessId)
  }, [pathname, refreshBusinessShifts, selectedBusinessCapabilities?.canOperate, selectedBusinessId, session])

  useEffect(() => {
    if (!session || !businessRosterShiftId || !selectedBusinessCapabilities?.canOperate) {
      setBusinessRoster([])
      return
    }
    void refreshBusinessRoster(businessRosterShiftId)
  }, [businessRosterShiftId, refreshBusinessRoster, selectedBusinessCapabilities?.canOperate, session])

  useEffect(() => {
    if (!session || !selectedBusinessId || !selectedBusinessCapabilities?.canManageTeam) {
      setBusinessTeam([])
      setBusinessPendingInvites([])
      setBusinessTeamError(null)
      return
    }

    void refreshBusinessTeamData(selectedBusinessId)
  }, [refreshBusinessTeamData, selectedBusinessCapabilities?.canManageTeam, selectedBusinessId, session])

  useEffect(() => {
    if (!session || !selectedBusinessId || selectedBusinessMembership?.memberRole !== 'owner') {
      setBusinessVerificationContext(null)
      setBusinessVerificationError(null)
      return
    }

    void refreshBusinessVerification(selectedBusinessId)
  }, [refreshBusinessVerification, selectedBusinessId, selectedBusinessMembership?.memberRole, session])

  const selectedBusinessShift = useMemo(
    () => businessContextShiftId
      ? businessShifts.find((item) => item.shift.id === businessContextShiftId)
      : undefined,
    [businessContextShiftId, businessShifts],
  )

  const selectedItem = useMemo(() => {
    const shiftMatch = pathname.match(/^\/shifts\/([^/]+)$/)
    if (!shiftMatch) return undefined

    const id = shiftMatch[1]
    return feedItems.find((item) => item.shift.id === id)
      ?? myBookings.find((item) => item.shift.id === id)
  }, [feedItems, myBookings, pathname])

  useEffect(() => {
    const resolved = resolveRouteAnalyticsEvent({
      previousKey: analyticsRouteKeyRef.current,
      pathname,
      feedReady: !feedLoading && !feedError,
      shiftId: selectedItem?.shift.id,
    })

    analyticsRouteKeyRef.current = resolved.nextKey
    if (resolved.event) trackAnalyticsEventBestEffort(resolved.event)
  }, [feedError, feedLoading, pathname, selectedItem?.shift.id])

  const ownBookingRecords = useMemo(
    () => myBookings.map((item) => item.booking),
    [myBookings],
  )

  const attendanceAction = useMemo(
    () => attendanceItem
      ? getWorkerShiftAction({ shift: attendanceItem.shift, booking: attendanceItem.booking })
      : null,
    [attendanceItem],
  )

  async function performPhoneGatedAction(action: PhoneGatedAction) {
    if (action.kind === 'complete_signup_phone') return

    if (action.kind === 'book_shift') {
      const item = feedItems.find((candidate) => candidate.shift.id === action.shiftId)
      if (item) {
        setBookingError(null)
        setBookingItem(item)
      }
      return
    }

    if (action.kind === 'create_business') {
      setBusinessCreateError(null)
      setBusinessCreateOpen(true)
      return
    }

    if (action.kind === 'open_business_verification') {
      setBusinessVerificationLoading(true)
      setBusinessVerificationError(null)
      try {
        const context = await ensureAndFetchBusinessVerificationContext(action.businessId)
        setSelectedBusinessId(action.businessId)
        setBusinessVerificationContext(context)
        navigate('/business/verification')
      } catch (error) {
        if (isPhoneVerificationRequiredError(error)) {
          setPhoneGateAction(action)
        } else {
          setBusinessVerificationError(getBusinessVerificationErrorMessage(error))
        }
      } finally {
        setBusinessVerificationLoading(false)
      }
      return
    }

    const invite = incomingBusinessInvites.find((candidate) => candidate.id === action.inviteId)
    if (invite) await performAcceptBusinessInvite(invite)
  }

  async function requestPhoneGatedAction(action: PhoneGatedAction) {
    if (!session) {
      if (action.kind === 'book_shift') {
        const item = feedItems.find((candidate) => candidate.shift.id === action.shiftId)
        if (item) setPendingBooking(item)
      }
      setAuthOpen(true)
      return
    }

    try {
      const state = await getCurrentPhoneVerificationState()
      if (!state.verified) {
        setPhoneGateAction(action)
        return
      }
    } catch {
      // Let the authoritative RPC decide when the verification-state read is unavailable.
    }

    await performPhoneGatedAction(action)
  }

  async function handlePhoneVerified() {
    const action = phoneGateAction
    if (!action) return

    try {
      const { data } = await getSupabaseClient().auth.getSession()
      if (data.session) setSession(data.session)
    } catch {
      // The server-side gate reads auth.users directly; session refresh is best-effort UX state.
    }

    if (session) {
      try {
        if (window.localStorage.getItem(PHONE_ONBOARDING_STORAGE_KEY) === session.user.id) {
          window.localStorage.removeItem(PHONE_ONBOARDING_STORAGE_KEY)
        }
      } catch {
        // Local persistence is only a UX resume aid.
      }
    }

    setPhoneGateAction(null)
    await performPhoneGatedAction(action)
  }

  useEffect(() => {
    if (!session || !pendingBooking) return

    const item = pendingBooking
    setPendingBooking(null)
    void requestPhoneGatedAction({ kind: 'book_shift', shiftId: item.shift.id })
  }, [session?.user.id, pendingBooking])

  function handleBookRequest(item: ShiftFeedItem) {
    setBookingError(null)
    trackAnalyticsEventBestEffort(getBookingCtaAnalyticsEvent(item.shift.id))
    void requestPhoneGatedAction({ kind: 'book_shift', shiftId: item.shift.id })
  }

  async function handleConfirmBooking(item: ShiftFeedItem) {
    setBookingSubmitting(true)
    setBookingError(null)

    try {
      await bookShift(item.shift.id)
      await Promise.all([refreshFeed(), refreshMyBookings()])
      setBookingItem(null)
    } catch (error) {
      if (isPhoneVerificationRequiredError(error)) {
        setBookingError(null)
        setPhoneGateAction({ kind: 'book_shift', shiftId: item.shift.id })
      } else {
        setBookingError(getBookingErrorMessage(error))
      }
    } finally {
      setBookingSubmitting(false)
    }
  }

  function handleAttendanceRequest(item: MyBookingItem) {
    const action = getWorkerShiftAction({ shift: item.shift, booking: item.booking })
    if (action.kind === 'none') return

    setAttendanceError(null)
    setAttendanceItem(item)
  }

  async function handleConfirmAttendance() {
    if (!attendanceItem) return

    const action = getWorkerShiftAction({
      shift: attendanceItem.shift,
      booking: attendanceItem.booking,
    })
    if (action.kind === 'none') {
      setAttendanceError('Trạng thái ca vừa thay đổi. Hãy tải lại lịch rồi thử lại.')
      return
    }

    setAttendanceSubmitting(true)
    setAttendanceError(null)

    try {
      if (action.kind === 'confirm') await confirmBooking(attendanceItem.booking.id)
      if (action.kind === 'check_in') await checkInBooking(attendanceItem.booking.id)
      if (action.kind === 'check_out') await checkOutBooking(attendanceItem.booking.id)

      await refreshMyBookings()
      setAttendanceItem(null)
    } catch (error) {
      setAttendanceError(getAttendanceErrorMessage(error))
    } finally {
      setAttendanceSubmitting(false)
    }
  }

  function handleWorkerCancellationRequest(item: MyBookingItem) {
    setWorkerCancellationError(null)
    setWorkerCancellationItem(item)
  }

  async function handleConfirmWorkerCancellation() {
    if (!workerCancellationItem) return

    setWorkerCancellationSubmitting(true)
    setWorkerCancellationError(null)

    try {
      await cancelWorkerBooking(workerCancellationItem.booking.id)
      await Promise.all([refreshMyBookings(), refreshFeed()])
      setWorkerCancellationItem(null)
    } catch (error) {
      setWorkerCancellationError(getCancellationErrorMessage(error))
    } finally {
      setWorkerCancellationSubmitting(false)
    }
  }

  function handleBusinessCompletionRequest(item: BusinessRosterItem) {
    setBusinessCompletionError(null)
    setBusinessCompletionItem(item)
  }

  async function handleConfirmBusinessCompletion() {
    if (!businessCompletionItem || !businessRosterShiftId || !selectedBusinessId) return

    setBusinessCompletionSubmitting(true)
    setBusinessCompletionError(null)

    try {
      await completeBusinessBooking(businessCompletionItem.booking.id)
      await Promise.all([
        refreshBusinessShifts(selectedBusinessId),
        refreshBusinessRoster(businessRosterShiftId),
        refreshMyBookings(),
      ])
      setBusinessCompletionItem(null)
    } catch (error) {
      setBusinessCompletionError(getBusinessErrorMessage(error))
    } finally {
      setBusinessCompletionSubmitting(false)
    }
  }

  function handleBusinessNoShowRequest(item: BusinessRosterItem) {
    setBusinessNoShowError(null)
    setBusinessNoShowItem(item)
  }

  async function handleConfirmBusinessNoShow() {
    if (!businessNoShowItem || !businessRosterShiftId || !selectedBusinessId) return

    setBusinessNoShowSubmitting(true)
    setBusinessNoShowError(null)

    try {
      await markBusinessNoShow(businessNoShowItem.booking.id)
      await Promise.all([
        refreshBusinessShifts(selectedBusinessId),
        refreshBusinessRoster(businessRosterShiftId),
        refreshMyBookings(),
      ])
      setBusinessNoShowItem(null)
    } catch (error) {
      setBusinessNoShowError(getBusinessErrorMessage(error))
    } finally {
      setBusinessNoShowSubmitting(false)
    }
  }

  function handleBusinessCancellationRequest(shift: BusinessShiftSummary) {
    setBusinessCancellationError(null)
    setBusinessCancellationShift(shift)
  }

  async function handleConfirmBusinessCancellation() {
    if (!businessCancellationShift || !selectedBusinessId) return

    setBusinessCancellationSubmitting(true)
    setBusinessCancellationError(null)

    try {
      await cancelBusinessShift(businessCancellationShift.shift.id)
      await Promise.all([
        refreshBusinessShifts(selectedBusinessId),
        refreshFeed(),
        refreshMyBookings(),
      ])
      setBusinessCancellationShift(null)
      navigate('/business')
    } catch (error) {
      setBusinessCancellationError(getBusinessErrorMessage(error))
    } finally {
      setBusinessCancellationSubmitting(false)
    }
  }

  function handleWorkerReviewRequest(item: MyBookingItem) {
    setTrustReviewError(null)
    setTrustReviewTarget({
      side: 'worker',
      bookingId: item.booking.id,
      subjectName: item.business.name,
      shiftTitle: item.shift.title,
      review: item.booking.trust?.review,
    })
  }

  function handleWorkerReportRequest(item: MyBookingItem) {
    setTrustReportError(null)
    setTrustReportTarget({
      side: 'worker',
      bookingId: item.booking.id,
      subjectName: item.business.name,
      shiftTitle: item.shift.title,
    })
  }

  function handleBusinessReviewRequest(item: BusinessRosterItem) {
    setTrustReviewError(null)
    setTrustReviewTarget({
      side: 'business',
      bookingId: item.booking.id,
      subjectName: item.worker.displayName,
      shiftTitle: selectedBusinessShift?.shift.title ?? 'Ca làm',
      review: item.booking.trust?.review,
    })
  }

  function handleBusinessReportRequest(item: BusinessRosterItem) {
    setTrustReportError(null)
    setTrustReportTarget({
      side: 'business',
      bookingId: item.booking.id,
      subjectName: item.worker.displayName,
      shiftTitle: selectedBusinessShift?.shift.title ?? 'Ca làm',
    })
  }

  async function handleSaveTrustReview(input: {
    sentiment: ReviewSentiment
    tags: string[]
    comment?: string
  }) {
    if (!trustReviewTarget) return

    setTrustReviewSubmitting(true)
    setTrustReviewError(null)

    try {
      await saveBookingReview({
        bookingId: trustReviewTarget.bookingId,
        actorSide: trustReviewTarget.side,
        sentiment: input.sentiment,
        tags: input.tags,
        comment: input.comment,
      })

      if (trustReviewTarget.side === 'worker') {
        await refreshMyBookings()
      } else if (businessRosterShiftId) {
        await refreshBusinessRoster(businessRosterShiftId)
      }

      setTrustReviewTarget(null)
    } catch (error) {
      setTrustReviewError(getTrustErrorMessage(error))
    } finally {
      setTrustReviewSubmitting(false)
    }
  }

  async function handleCreateTrustReport(input: { category: string; details?: string }) {
    if (!trustReportTarget) return

    setTrustReportSubmitting(true)
    setTrustReportError(null)

    try {
      await createBookingReport({
        bookingId: trustReportTarget.bookingId,
        actorSide: trustReportTarget.side,
        category: input.category,
        details: input.details,
      })

      if (trustReportTarget.side === 'worker') {
        await refreshMyBookings()
      } else if (businessRosterShiftId) {
        await refreshBusinessRoster(businessRosterShiftId)
      }

      setTrustReportTarget(null)
    } catch (error) {
      setTrustReportError(getTrustErrorMessage(error))
    } finally {
      setTrustReportSubmitting(false)
    }
  }

  async function handleSaveBusinessShift(values: BusinessShiftFormValues, publish: boolean) {
    if (!selectedBusinessId) return

    setBusinessShiftEditorSubmitting(true)
    setBusinessShiftEditorError(null)

    try {
      const shiftId = await saveBusinessShift({
        businessId: selectedBusinessId,
        shiftId: businessEditShiftId ?? undefined,
        input: toShiftMutationInput(values),
        publish,
      })

      await Promise.all([
        refreshBusinessShifts(selectedBusinessId),
        refreshFeed(),
      ])
      navigate(`/business/shifts/${shiftId}`)
    } catch (error) {
      setBusinessShiftEditorError(getBusinessErrorMessage(error))
    } finally {
      setBusinessShiftEditorSubmitting(false)
    }
  }

  async function handleUploadBusinessVerificationEvidence(
    kind: VerificationEvidenceKind,
    file: File,
  ) {
    if (!selectedBusinessId) return

    setBusinessVerificationUploading(true)
    setBusinessVerificationError(null)
    try {
      await uploadBusinessVerificationEvidence({
        businessId: selectedBusinessId,
        kind,
        file,
      })
      await refreshBusinessVerification(selectedBusinessId)
    } catch (error) {
      if (isPhoneVerificationRequiredError(error)) {
        setPhoneGateAction({ kind: 'open_business_verification', businessId: selectedBusinessId })
      } else {
        setBusinessVerificationError(getBusinessVerificationErrorMessage(error))
      }
    } finally {
      setBusinessVerificationUploading(false)
    }
  }

  async function handleRemoveBusinessVerificationEvidence(evidence: BusinessVerificationEvidence) {
    if (!selectedBusinessId) return

    setBusinessVerificationRemovingId(evidence.id)
    setBusinessVerificationError(null)
    try {
      await removeUnsubmittedBusinessVerificationEvidence(evidence)
      await refreshBusinessVerification(selectedBusinessId)
    } catch (error) {
      setBusinessVerificationError(getBusinessVerificationErrorMessage(error))
    } finally {
      setBusinessVerificationRemovingId(null)
    }
  }

  async function handlePreviewBusinessVerificationEvidence(evidence: BusinessVerificationEvidence) {
    setBusinessVerificationPreviewingId(evidence.id)
    setBusinessVerificationError(null)
    try {
      const url = await createBusinessVerificationEvidencePreview(evidence)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (error) {
      setBusinessVerificationError(getBusinessVerificationErrorMessage(error))
    } finally {
      setBusinessVerificationPreviewingId(null)
    }
  }

  async function handleSubmitBusinessVerification(values: BusinessVerificationFormValues) {
    if (!selectedBusinessId) return

    setBusinessVerificationSubmitting(true)
    setBusinessVerificationError(null)
    try {
      await submitBusinessVerification(selectedBusinessId, values)
      await refreshBusinessVerification(selectedBusinessId)
      navigate('/business')
    } catch (error) {
      if (isPhoneVerificationRequiredError(error)) {
        setPhoneGateAction({ kind: 'open_business_verification', businessId: selectedBusinessId })
      } else {
        setBusinessVerificationError(getBusinessVerificationErrorMessage(error))
      }
    } finally {
      setBusinessVerificationSubmitting(false)
    }
  }

  async function handleCreateBusiness(values: BusinessCreateValues) {
    setBusinessCreateSubmitting(true)
    setBusinessCreateError(null)

    try {
      const businessId = await createBusiness(values)
      await Promise.all([
        refreshBusinessMemberships(),
        refreshFeed(),
      ])
      setSelectedBusinessId(businessId)
      setBusinessShifts([])
      setBusinessCreateOpen(false)
      navigate('/business')
    } catch (error) {
      if (isPhoneVerificationRequiredError(error)) {
        setBusinessCreateError(null)
        setPhoneGateAction({ kind: 'create_business' })
      } else {
        setBusinessCreateError(getBusinessOnboardingErrorMessage(error))
      }
    } finally {
      setBusinessCreateSubmitting(false)
    }
  }

  async function performAcceptBusinessInvite(invite: BusinessIncomingInvite) {
    setAcceptingBusinessInviteId(invite.id)
    setIncomingBusinessInvitesError(null)

    try {
      const businessId = await acceptBusinessInvite(invite.id)
      await Promise.all([
        refreshIncomingBusinessInvites(),
        refreshBusinessMemberships(),
        refreshFeed(),
      ])
      setSelectedBusinessId(businessId)
      setBusinessShifts([])
      navigate('/business')
    } catch (error) {
      if (isPhoneVerificationRequiredError(error)) {
        setIncomingBusinessInvitesError(null)
        setPhoneGateAction({ kind: 'accept_business_invite', inviteId: invite.id })
      } else {
        setIncomingBusinessInvitesError(getBusinessOnboardingErrorMessage(error))
      }
    } finally {
      setAcceptingBusinessInviteId(null)
    }
  }

  function handleAcceptBusinessInvite(invite: BusinessIncomingInvite) {
    void requestPhoneGatedAction({ kind: 'accept_business_invite', inviteId: invite.id })
  }

  async function handleInviteBusinessManager(email: string) {
    if (!selectedBusinessId) return

    setBusinessInviteSubmitting(true)
    setBusinessInviteError(null)
    try {
      await inviteBusinessManager(selectedBusinessId, email)
      await refreshBusinessTeamData(selectedBusinessId)
      setBusinessInviteOpen(false)
    } catch (error) {
      setBusinessInviteError(getBusinessOnboardingErrorMessage(error))
    } finally {
      setBusinessInviteSubmitting(false)
    }
  }

  async function handleConfirmBusinessTeamAction() {
    if (!selectedBusinessId || !businessTeamAction) return

    setBusinessTeamActionSubmitting(true)
    setBusinessTeamActionError(null)
    try {
      if (businessTeamAction.kind === 'revoke_invite') {
        await revokeBusinessInvite(businessTeamAction.inviteId)
      } else {
        await removeBusinessManager(selectedBusinessId, businessTeamAction.managerUserId)
      }
      await refreshBusinessTeamData(selectedBusinessId)
      setBusinessTeamAction(null)
    } catch (error) {
      setBusinessTeamActionError(getBusinessOnboardingErrorMessage(error))
    } finally {
      setBusinessTeamActionSubmitting(false)
    }
  }

  async function handleSignOut() {
    try {
      await getSupabaseClient().auth.signOut()
    } finally {
      setSession(null)
      setPhoneGateAction(null)
      setPendingBooking(null)
      setMyBookings([])
      setAttendanceItem(null)
      setBusinessMemberships([])
      setSelectedBusinessId(null)
      setBusinessShifts([])
      setBusinessRoster([])
      setBusinessCompletionItem(null)
      setBusinessNoShowItem(null)
      setWorkerCancellationItem(null)
      setBusinessCancellationShift(null)
      setBusinessShiftEditorError(null)
      setIncomingBusinessInvites([])
      setBusinessCreateOpen(false)
      setBusinessCreateError(null)
      setBusinessTeam([])
      setBusinessPendingInvites([])
      setBusinessInviteOpen(false)
      setBusinessInviteError(null)
      setBusinessTeamAction(null)
      setBusinessTeamActionError(null)
      setBusinessVerificationContext(null)
      setBusinessVerificationError(null)
      setBusinessVerificationLoading(false)
      setBusinessVerificationSubmitting(false)
      setBusinessVerificationUploading(false)
      setBusinessVerificationRemovingId(null)
      setBusinessVerificationPreviewingId(null)
      setTrustReviewTarget(null)
      setTrustReportTarget(null)
      navigate('/')
    }
  }

  return (
    <div className="site-shell">
      <header className="topbar">
        <button className="brand" type="button" onClick={() => navigate('/')} aria-label="Về danh sách ca">
          <span className="brand__mark">S</span>
          <span>ShiftHuế</span>
        </button>

        <div className="topbar__right">
          <div className="topbar__location" aria-label="Khu vực hiện tại">
            <span className="location-dot" />
            Huế
          </div>

          {session ? (
            <>
              <button
                className={pathname === '/my-shifts' ? 'topbar-link topbar-link--active' : 'topbar-link'}
                type="button"
                onClick={() => navigate('/my-shifts')}
              >
                Ca của tôi
              </button>
              <button
                className={pathname.startsWith('/business') ? 'topbar-link topbar-link--active' : 'topbar-link'}
                type="button"
                onClick={() => navigate('/business')}
              >
                Nơi làm việc
              </button>
              {isAdmin ? (
                <button
                  className={pathname.startsWith('/admin') ? 'topbar-link topbar-link--active' : 'topbar-link'}
                  type="button"
                  onClick={() => navigate('/admin/businesses')}
                >
                  Quản trị
                </button>
              ) : null}
              <button className="account-button" type="button" onClick={() => void handleSignOut()} title="Đăng xuất">
                <span>{session.user.email?.charAt(0).toUpperCase() ?? 'W'}</span>
                <span className="account-button__label">Đăng xuất</span>
              </button>
            </>
          ) : (
            <button className="topbar-link" type="button" onClick={() => setAuthOpen(true)} disabled={!authReady}>
              Đăng nhập
            </button>
          )}
        </div>
      </header>

      {pathname === '/' ? (
        <ShiftFeed
          items={feedItems}
          loading={feedLoading}
          errorMessage={feedError}
          filter={filter}
          onFilterChange={setFilter}
          onOpenShift={(item) => navigate(`/shifts/${item.shift.id}`)}
          onRetry={() => void refreshFeed()}
        />
      ) : pathname === '/my-shifts' ? (
        <MyShiftsPage
          session={session}
          loading={myBookingsLoading}
          errorMessage={myBookingsError}
          items={myBookings}
          onLogin={() => setAuthOpen(true)}
          onOpenShift={(item) => navigate(`/shifts/${item.shift.id}`)}
          onBrowse={() => navigate('/')}
          onRetry={() => void refreshMyBookings()}
          onAttendanceAction={handleAttendanceRequest}
          onCancel={handleWorkerCancellationRequest}
          onReview={handleWorkerReviewRequest}
          onReport={handleWorkerReportRequest}
        />
      ) : pathname.startsWith('/admin/businesses') ? (
        !session ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Khu vực quản trị</p>
            <h1>Đăng nhập để tiếp tục.</h1>
            <button className="primary-button" type="button" onClick={() => setAuthOpen(true)}>Đăng nhập</button>
          </main>
        ) : (
          <AdminMfaGate>
            <AdminVerificationArea
              pathname={pathname}
              navigate={navigate}
              onVerificationChanged={() => {
                void refreshFeed()
                void refreshBusinessMemberships()
                if (selectedBusinessId) {
                  void refreshBusinessVerification(selectedBusinessId)
                  void refreshBusinessShifts(selectedBusinessId)
                }
              }}
            />
          </AdminMfaGate>
        )
      ) : pathname === '/business' ? (
        !session ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Dành cho nơi làm việc</p>
            <h1>Đăng nhập để quản lý ca.</h1>
            <p>Một tài khoản ShiftHuế có thể vừa tìm ca vừa quản lý nơi làm việc.</p>
            <button className="primary-button" type="button" onClick={() => setAuthOpen(true)}>Đăng nhập</button>
          </main>
        ) : businessMembershipsLoading || incomingBusinessInvitesLoading ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Nơi làm việc</p>
            <h1>Đang tải nơi làm việc…</h1>
          </main>
        ) : operatorMemberships.length === 0 ? (
          <BusinessOnboarding
            incomingInvites={incomingBusinessInvites}
            acceptingInviteId={acceptingBusinessInviteId}
            inviteErrorMessage={incomingBusinessInvitesError}
            onCreateBusiness={() => {
              void requestPhoneGatedAction({ kind: 'create_business' })
            }}
            onAcceptInvite={(invite) => void handleAcceptBusinessInvite(invite)}
          />
        ) : (
          <BusinessDashboard
            memberships={operatorMemberships}
            selectedBusinessId={selectedBusinessId}
            shifts={businessShifts}
            loading={businessShiftsLoading}
            errorMessage={businessShiftsError}
            incomingInvites={incomingBusinessInvites}
            acceptingInviteId={acceptingBusinessInviteId}
            incomingInviteErrorMessage={incomingBusinessInvitesError}
            onAcceptInvite={(invite) => void handleAcceptBusinessInvite(invite)}
            verificationPanel={selectedBusinessMembership?.memberRole === 'owner' ? (
              businessVerificationLoading ? (
                <section className="business-verification-panel">
                  <div className="data-state"><strong>Đang tải phần xác minh…</strong></div>
                </section>
              ) : businessVerificationError ? (
                <section className="business-verification-panel">
                  <div className="data-state data-state--error">
                    <strong>Chưa tải được phần xác minh</strong>
                    <span>{businessVerificationError}</span>
                    <button
                      className="secondary-button"
                      type="button"
                      onClick={() => {
                        if (selectedBusinessId) void refreshBusinessVerification(selectedBusinessId)
                      }}
                    >
                      Thử lại
                    </button>
                  </div>
                </section>
              ) : (
                <BusinessVerificationPanel
                  status={businessVerificationContext?.status ?? 'draft'}
                  isOwner
                  decisionNote={businessVerificationContext?.decisionNote}
                  onOpenVerification={() => {
                    if (selectedBusinessId) {
                      void requestPhoneGatedAction({
                        kind: 'open_business_verification',
                        businessId: selectedBusinessId,
                      })
                    }
                  }}
                />
              )
            ) : undefined}
            teamPanel={selectedBusinessCapabilities?.canManageTeam ? (
              <BusinessTeamPanel
                team={businessTeam}
                pendingInvites={businessPendingInvites}
                loading={businessTeamLoading}
                errorMessage={businessTeamError}
                onInvite={() => {
                  setBusinessInviteError(null)
                  setBusinessInviteOpen(true)
                }}
                onRevokeInvite={(invite) => {
                  setBusinessTeamActionError(null)
                  setBusinessTeamAction({
                    kind: 'revoke_invite',
                    inviteId: invite.id,
                    label: invite.invitedEmail,
                  })
                }}
                onRemoveManager={(member) => {
                  setBusinessTeamActionError(null)
                  setBusinessTeamAction({
                    kind: 'remove_manager',
                    managerUserId: member.userId,
                    label: member.displayName,
                  })
                }}
                onRetry={() => {
                  if (selectedBusinessId) void refreshBusinessTeamData(selectedBusinessId)
                }}
              />
            ) : undefined}
            onSelectBusiness={(businessId) => {
              setSelectedBusinessId(businessId)
              setBusinessShifts([])
              setBusinessTeam([])
              setBusinessPendingInvites([])
              setBusinessVerificationContext(null)
              setBusinessVerificationError(null)
            }}
            onOpenShift={(shiftId) => navigate(`/business/shifts/${shiftId}`)}
            onCreateShift={() => {
              setBusinessShiftEditorError(null)
              navigate('/business/shifts/new')
            }}
            onRetry={() => {
              if (selectedBusinessId) void refreshBusinessShifts(selectedBusinessId)
            }}
          />
        )
      ) : isBusinessVerificationRoute ? (
        !session ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Xác minh nơi làm việc</p>
            <h1>Đăng nhập để tiếp tục.</h1>
            <button className="primary-button" type="button" onClick={() => setAuthOpen(true)}>Đăng nhập</button>
          </main>
        ) : businessMembershipsLoading ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Xác minh nơi làm việc</p>
            <h1>Đang tải nơi làm việc…</h1>
          </main>
        ) : selectedBusinessMembership?.memberRole !== 'owner' ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Xác minh nơi làm việc</p>
            <h1>Chỉ Chủ nơi làm việc có thể quản lý phần này.</h1>
            <button className="primary-button" type="button" onClick={() => navigate('/business')}>Về dashboard</button>
          </main>
        ) : businessVerificationLoading ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Xác minh nơi làm việc</p>
            <h1>Đang tải thông tin…</h1>
          </main>
        ) : businessVerificationContext ? (
          <BusinessVerificationForm
            context={businessVerificationContext}
            isSubmitting={businessVerificationSubmitting}
            isUploading={businessVerificationUploading}
            removingEvidenceId={businessVerificationRemovingId}
            previewingEvidenceId={businessVerificationPreviewingId}
            errorMessage={businessVerificationError}
            onBack={() => navigate('/business')}
            onSubmit={(values) => void handleSubmitBusinessVerification(values)}
            onUpload={(kind, file) => void handleUploadBusinessVerificationEvidence(kind, file)}
            onRemoveEvidence={(evidence) => void handleRemoveBusinessVerificationEvidence(evidence)}
            onPreviewEvidence={(evidence) => void handlePreviewBusinessVerificationEvidence(evidence)}
          />
        ) : (
          <main className="page-container empty-state">
            <p className="eyebrow">Xác minh nơi làm việc</p>
            <h1>Phần xác minh chưa sẵn sàng.</h1>
            <p>{businessVerificationError ?? 'Mở lại phần xác minh để tiếp tục.'}</p>
            <button
              className="primary-button"
              type="button"
              onClick={() => {
                if (selectedBusinessId) {
                  void requestPhoneGatedAction({
                    kind: 'open_business_verification',
                    businessId: selectedBusinessId,
                  })
                }
              }}
            >
              Mở phần xác minh
            </button>
          </main>
        )
      ) : isBusinessCreateRoute ? (
        !session ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Tạo ca mới</p>
            <h1>Đăng nhập để tạo ca.</h1>
            <button className="primary-button" type="button" onClick={() => setAuthOpen(true)}>Đăng nhập</button>
          </main>
        ) : businessMembershipsLoading ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Tạo ca mới</p>
            <h1>Đang tải nơi làm việc…</h1>
          </main>
        ) : selectedBusinessMembership && selectedBusinessCapabilities?.canOperate ? (
          <BusinessShiftEditor
            membership={selectedBusinessMembership}
            isSubmitting={businessShiftEditorSubmitting}
            errorMessage={businessShiftEditorError}
            onBack={() => navigate('/business')}
            onSave={(values, publish) => void handleSaveBusinessShift(values, publish)}
          />
        ) : (
          <main className="page-container empty-state">
            <p className="eyebrow">Tạo ca mới</p>
            <h1>Bạn chưa có quyền tạo ca.</h1>
            <button className="primary-button" type="button" onClick={() => navigate('/business')}>Về dashboard</button>
          </main>
        )
      ) : businessEditShiftId ? (
        !session ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Chỉnh sửa ca</p>
            <h1>Đăng nhập để chỉnh ca.</h1>
            <button className="primary-button" type="button" onClick={() => setAuthOpen(true)}>Đăng nhập</button>
          </main>
        ) : selectedBusinessShift && selectedBusinessMembership && selectedBusinessCapabilities?.canOperate ? (
          <BusinessShiftEditor
            membership={selectedBusinessMembership}
            shift={selectedBusinessShift}
            isSubmitting={businessShiftEditorSubmitting}
            errorMessage={businessShiftEditorError}
            onBack={() => navigate(`/business/shifts/${businessEditShiftId}`)}
            onSave={(values, publish) => void handleSaveBusinessShift(values, publish)}
          />
        ) : businessMembershipsLoading || businessShiftsLoading ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Chỉnh sửa ca</p>
            <h1>Đang tải ca…</h1>
          </main>
        ) : (
          <main className="page-container empty-state">
            <p className="eyebrow">Không chỉnh được ca</p>
            <h1>Ca này không thuộc nơi làm việc của bạn.</h1>
            <button className="primary-button" type="button" onClick={() => navigate('/business')}>Về dashboard</button>
          </main>
        )
      ) : businessRosterShiftId ? (
        !session ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Roster ca làm</p>
            <h1>Đăng nhập để xem roster.</h1>
            <button className="primary-button" type="button" onClick={() => setAuthOpen(true)}>Đăng nhập</button>
          </main>
        ) : selectedBusinessShift && selectedBusinessCapabilities?.canOperate ? (
          <BusinessRoster
            shift={selectedBusinessShift}
            items={businessRoster}
            loading={businessRosterLoading}
            errorMessage={businessRosterError}
            onBack={() => navigate('/business')}
            onEdit={() => {
              setBusinessShiftEditorError(null)
              navigate(`/business/shifts/${businessRosterShiftId}/edit`)
            }}
            onComplete={handleBusinessCompletionRequest}
            canMarkNoShow={Boolean(selectedBusinessCapabilities?.canOperate)}
            onMarkNoShow={handleBusinessNoShowRequest}
            canManageTrust={Boolean(selectedBusinessCapabilities?.canOperate)}
            onReview={handleBusinessReviewRequest}
            onReport={handleBusinessReportRequest}
            onCancel={() => handleBusinessCancellationRequest(selectedBusinessShift)}
            onRetry={() => void refreshBusinessRoster(businessRosterShiftId)}
          />
        ) : businessMembershipsLoading || businessShiftsLoading ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Roster ca làm</p>
            <h1>Đang tải ca…</h1>
          </main>
        ) : (
          <main className="page-container empty-state">
            <p className="eyebrow">Không mở được roster</p>
            <h1>Ca này không thuộc nơi làm việc của bạn.</h1>
            <button className="primary-button" type="button" onClick={() => navigate('/business')}>Về dashboard</button>
          </main>
        )
      ) : selectedItem ? (
        <ShiftDetail
          item={selectedItem}
          bookings={ownBookingRecords}
          workerId={session?.user.id ?? 'anonymous'}
          onBack={() => navigate('/')}
          onBook={() => handleBookRequest(selectedItem)}
        />
      ) : feedLoading ? (
        <main className="page-container empty-state">
          <p className="eyebrow">Đang tải ca</p>
          <h1>Một chút nhé…</h1>
        </main>
      ) : (
        <main className="page-container empty-state">
          <p className="eyebrow">Không tìm thấy ca</p>
          <h1>Ca này không còn ở đây.</h1>
          <p>Có thể ca đã đủ người hoặc đường dẫn đã cũ. Quay lại để xem những ca đang mở.</p>
          <button className="primary-button" type="button" onClick={() => navigate('/')}>
            Xem ca đang mở
          </button>
        </main>
      )}

      {authOpen ? (
        <AuthModal onClose={() => setAuthOpen(false)} />
      ) : null}

      {businessCreateOpen ? (
        <BusinessCreateModal
          isSubmitting={businessCreateSubmitting}
          errorMessage={businessCreateError}
          onClose={() => {
            if (!businessCreateSubmitting) {
              setBusinessCreateOpen(false)
              setBusinessCreateError(null)
            }
          }}
          onSubmit={(values) => void handleCreateBusiness(values)}
        />
      ) : null}

      {businessInviteOpen && selectedBusinessMembership ? (
        <BusinessInviteModal
          businessName={selectedBusinessMembership.business.name}
          isSubmitting={businessInviteSubmitting}
          errorMessage={businessInviteError}
          onClose={() => {
            if (!businessInviteSubmitting) {
              setBusinessInviteOpen(false)
              setBusinessInviteError(null)
            }
          }}
          onSubmit={(email) => void handleInviteBusinessManager(email)}
        />
      ) : null}

      {businessTeamAction ? (
        <BusinessTeamActionModal
          action={businessTeamAction}
          isSubmitting={businessTeamActionSubmitting}
          errorMessage={businessTeamActionError}
          onClose={() => {
            if (!businessTeamActionSubmitting) {
              setBusinessTeamAction(null)
              setBusinessTeamActionError(null)
            }
          }}
          onConfirm={() => void handleConfirmBusinessTeamAction()}
        />
      ) : null}

      {bookingItem ? (
        <BookingModal
          shift={bookingItem.shift}
          business={bookingItem.business}
          onClose={() => {
            if (!bookingSubmitting) {
              setBookingItem(null)
              setBookingError(null)
            }
          }}
          onConfirm={() => void handleConfirmBooking(bookingItem)}
          isSubmitting={bookingSubmitting}
          errorMessage={bookingError}
        />
      ) : null}

      {attendanceItem && attendanceAction ? (
        <AttendanceActionModal
          item={attendanceItem}
          action={attendanceAction}
          isSubmitting={attendanceSubmitting}
          errorMessage={attendanceError}
          onClose={() => {
            if (!attendanceSubmitting) {
              setAttendanceItem(null)
              setAttendanceError(null)
            }
          }}
          onConfirm={() => void handleConfirmAttendance()}
        />
      ) : null}

      {workerCancellationItem ? (
        <CancellationModal
          mode="worker"
          shift={workerCancellationItem.shift}
          businessName={workerCancellationItem.business.name}
          isSubmitting={workerCancellationSubmitting}
          errorMessage={workerCancellationError}
          onClose={() => {
            if (!workerCancellationSubmitting) {
              setWorkerCancellationItem(null)
              setWorkerCancellationError(null)
            }
          }}
          onConfirm={() => void handleConfirmWorkerCancellation()}
        />
      ) : null}

      {businessCancellationShift ? (
        <CancellationModal
          mode="business"
          shift={businessCancellationShift.shift}
          businessName={selectedBusinessMembership?.business.name}
          affectedWorkers={businessCancellationShift.bookedWorkers}
          isSubmitting={businessCancellationSubmitting}
          errorMessage={businessCancellationError}
          onClose={() => {
            if (!businessCancellationSubmitting) {
              setBusinessCancellationShift(null)
              setBusinessCancellationError(null)
            }
          }}
          onConfirm={() => void handleConfirmBusinessCancellation()}
        />
      ) : null}

      {businessNoShowItem && selectedBusinessShift ? (
        <NoShowModal
          item={businessNoShowItem}
          shift={selectedBusinessShift}
          isSubmitting={businessNoShowSubmitting}
          errorMessage={businessNoShowError}
          onClose={() => {
            if (!businessNoShowSubmitting) {
              setBusinessNoShowItem(null)
              setBusinessNoShowError(null)
            }
          }}
          onConfirm={() => void handleConfirmBusinessNoShow()}
        />
      ) : null}

      {businessCompletionItem && selectedBusinessShift ? (
        <BusinessCompletionModal
          item={businessCompletionItem}
          shift={selectedBusinessShift}
          isSubmitting={businessCompletionSubmitting}
          errorMessage={businessCompletionError}
          onClose={() => {
            if (!businessCompletionSubmitting) {
              setBusinessCompletionItem(null)
              setBusinessCompletionError(null)
            }
          }}
          onConfirm={() => void handleConfirmBusinessCompletion()}
        />
      ) : null}

      {trustReviewTarget ? (
        <ReviewModal
          side={trustReviewTarget.side}
          subjectName={trustReviewTarget.subjectName}
          shiftTitle={trustReviewTarget.shiftTitle}
          existingReview={trustReviewTarget.review}
          isSubmitting={trustReviewSubmitting}
          errorMessage={trustReviewError}
          onClose={() => {
            if (!trustReviewSubmitting) {
              setTrustReviewTarget(null)
              setTrustReviewError(null)
            }
          }}
          onSubmit={(input) => void handleSaveTrustReview(input)}
        />
      ) : null}

      {trustReportTarget ? (
        <ReportModal
          side={trustReportTarget.side}
          subjectName={trustReportTarget.subjectName}
          shiftTitle={trustReportTarget.shiftTitle}
          isSubmitting={trustReportSubmitting}
          errorMessage={trustReportError}
          onClose={() => {
            if (!trustReportSubmitting) {
              setTrustReportTarget(null)
              setTrustReportError(null)
            }
          }}
          onSubmit={(input) => void handleCreateTrustReport(input)}
        />
      ) : null}

      {session && phoneGateAction ? (
        <PhoneVerificationModal
          requiredActionLabel={getPhoneRequiredActionLabel(phoneGateAction)}
          onClose={() => setPhoneGateAction(null)}
          onVerified={() => void handlePhoneVerified()}
        />
      ) : null}
    </div>
  )
}

interface ShiftFeedProps {
  items: ShiftFeedItem[]
  loading: boolean
  errorMessage: string | null
  filter: ShiftFilter
  onFilterChange: (filter: ShiftFilter) => void
  onOpenShift: (item: ShiftFeedItem) => void
  onRetry: () => void
}

function ShiftFeed({
  items,
  loading,
  errorMessage,
  filter,
  onFilterChange,
  onOpenShift,
  onRetry,
}: ShiftFeedProps) {
  const visibleItems = items.filter(
    (item) => filter === 'all' || item.shift.jobType === filter,
  )

  return (
    <main className="page-container feed-page">
      <section className="feed-hero" aria-labelledby="feed-title">
        <div>
          <p className="eyebrow">Ca làm tại Huế</p>
          <h1 id="feed-title">Rảnh ca nào, làm ca đó.</h1>
          <p>Chọn ca hợp lịch, xem rõ việc và tiền công trước khi đặt.</p>
        </div>
        <div className="feed-hero__stat">
          <strong>{items.length}</strong>
          <span>ca đang mở</span>
        </div>
      </section>

      <section className="shift-section" aria-labelledby="available-shifts-title">
        <div className="section-heading">
          <div>
            <p className="section-kicker">Gợi ý cho bạn</p>
            <h2 id="available-shifts-title">Ca sắp tới</h2>
          </div>
          <span className="section-count">{visibleItems.length} ca</span>
        </div>

        <div className="filter-row" aria-label="Lọc theo công việc">
          {filters.map((item) => (
            <button
              className={`filter-chip${filter === item.value ? ' filter-chip--active' : ''}`}
              type="button"
              key={item.value}
              aria-pressed={filter === item.value}
              onClick={() => onFilterChange(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="data-state">
            <strong>Đang tìm ca gần bạn…</strong>
            <span>ShiftHuế đang lấy những ca còn chỗ.</span>
          </div>
        ) : errorMessage ? (
          <div className="data-state data-state--error">
            <strong>Chưa tải được ca</strong>
            <span>{errorMessage}</span>
            <button className="secondary-button" type="button" onClick={onRetry}>Thử lại</button>
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="data-state">
            <strong>Chưa có ca phù hợp bộ lọc này</strong>
            <span>Thử chọn loại công việc khác nhé.</span>
          </div>
        ) : (
          <div className="shift-list">
            {visibleItems.map((item) => (
              <ShiftCard
                key={item.shift.id}
                shift={item.shift}
                business={item.business}
                remainingSlots={item.remainingSlots}
                onOpen={() => onOpenShift(item)}
              />
            ))}
          </div>
        )}
      </section>
    </main>
  )
}

interface ShiftDetailProps {
  item: ShiftFeedItem
  bookings: ShiftBooking[]
  workerId: string
  onBack: () => void
  onBook: () => void
}

function ShiftDetail({ item, bookings, workerId, onBack, onBook }: ShiftDetailProps) {
  const { shift, business, remainingSlots } = item
  const alreadyBooked = bookings.some(
    (booking) => booking.shiftId === shift.id && booking.status !== 'cancelled',
  )
  const bookingGuard = getBookingGuard({
    shift,
    bookings,
    workerId,
    remainingSlots,
  })

  const actionLabel = alreadyBooked
    ? 'Bạn đã đặt ca này'
    : bookingGuard.allowed
      ? 'Đặt ca này'
      : bookingGuard.reason === 'shift_full'
        ? 'Ca đã đủ người'
        : 'Ca không còn nhận đặt'

  return (
    <main className="page-container detail-page">
      <button className="back-button" type="button" onClick={onBack}>
        <span aria-hidden="true">←</span>
        Danh sách ca
      </button>

      <div className="detail-layout">
        <article className="detail-content">
          <div className="detail-heading">
            <span className="shift-card__type">{jobTypeLabels[shift.jobType]}</span>
            <p className="detail-business">
              {business.name}
              {business.isVerified ? <span className="verified-badge">✓ Đã xác minh</span> : null}
            </p>
            <h1>{shift.title}</h1>
            <p className="detail-address">{shift.address}</p>
          </div>

          <div className="detail-facts">
            <div>
              <span>Ngày làm</span>
              <strong>{formatShiftDate(shift.startsAt)}</strong>
            </div>
            <div>
              <span>Thời gian</span>
              <strong>{formatShiftTimeRange(shift)}</strong>
              <small>{formatDuration(shift)}</small>
            </div>
            <div>
              <span>Chỗ còn lại</span>
              <strong>{remainingSlots}/{shift.slotsTotal} chỗ</strong>
            </div>
          </div>

          <section className="detail-section">
            <h2>Công việc trong ca</h2>
            <p>{shift.description}</p>
          </section>

          <section className="detail-section">
            <h2>Bạn cần chuẩn bị</h2>
            <ul className="detail-list">
              {shift.requirements.map((requirement) => (
                <li key={requirement}>{requirement}</li>
              ))}
            </ul>
          </section>

          {shift.benefits.length > 0 ? (
            <section className="detail-section">
              <h2>Trong ca có</h2>
              <ul className="detail-list detail-list--positive">
                {shift.benefits.map((benefit) => (
                  <li key={benefit}>{benefit}</li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="workplace-card">
            <div className="workplace-card__avatar">{business.name.charAt(0)}</div>
            <div>
              <p>Nơi làm việc</p>
              <strong>{business.name}</strong>
              <span>{business.address}</span>
              {business.isVerified ? (
                <small className="workplace-card__verification-note">
                  ShiftHuế đã kiểm tra thông tin nơi làm việc và quyền quản lý của tài khoản tuyển dụng.
                </small>
              ) : null}
            </div>
            {business.isVerified ? <span className="verified-badge">✓ Đã xác minh</span> : null}
          </section>
        </article>

        <aside className="booking-panel" aria-label="Thông tin đặt ca">
          <p className="booking-panel__label">Tiền công</p>
          <div className="booking-panel__pay">
            <strong>{formatVnd(shift.payAmountVnd)}</strong>
            <span>/ ca</span>
          </div>
          <p className="booking-panel__payment">Nơi làm việc trả trực tiếp sau ca trong giai đoạn beta.</p>
          <div className="booking-panel__divider" />
          <div className="booking-panel__row">
            <span>{formatShiftDate(shift.startsAt)}</span>
            <strong>{formatShiftTimeRange(shift)}</strong>
          </div>
          <div className="booking-panel__row">
            <span>Chỗ còn lại</span>
            <strong>{remainingSlots} chỗ</strong>
          </div>
          <button
            className="primary-button primary-button--full"
            type="button"
            disabled={alreadyBooked || !bookingGuard.allowed}
            onClick={onBook}
          >
            {actionLabel}
          </button>
          <p className="booking-panel__free">Đặt ca miễn phí · Không cần nộp CV</p>
        </aside>
      </div>
    </main>
  )
}

interface MyShiftsPageProps {
  session: AppSession | null
  loading: boolean
  errorMessage: string | null
  items: MyBookingItem[]
  onLogin: () => void
  onOpenShift: (item: MyBookingItem) => void
  onBrowse: () => void
  onRetry: () => void
  onAttendanceAction: (item: MyBookingItem) => void
  onCancel: (item: MyBookingItem) => void
  onReview: (item: MyBookingItem) => void
  onReport: (item: MyBookingItem) => void
}

function MyShiftsPage({
  session,
  loading,
  errorMessage,
  items,
  onLogin,
  onOpenShift,
  onBrowse,
  onRetry,
  onAttendanceAction,
  onCancel,
  onReview,
  onReport,
}: MyShiftsPageProps) {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(intervalId)
  }, [])

  if (!session) {
    return (
      <main className="page-container empty-state">
        <p className="eyebrow">Ca của tôi</p>
        <h1>Đăng nhập để xem ca đã đặt.</h1>
        <p>ShiftHuế lưu các ca của bạn theo tài khoản để bạn có thể quay lại bất cứ lúc nào.</p>
        <button className="primary-button" type="button" onClick={onLogin}>Đăng nhập</button>
      </main>
    )
  }

  return (
    <main className="page-container my-shifts-page">
      <section className="my-shifts-heading">
        <div>
          <p className="eyebrow">Ca của tôi</p>
          <h1>Lịch làm đã đặt</h1>
          <p>Theo dõi những ca bạn đã giữ chỗ trên ShiftHuế.</p>
        </div>
        <button className="secondary-button" type="button" onClick={onBrowse}>Tìm thêm ca</button>
      </section>

      {loading ? (
        <div className="data-state"><strong>Đang tải lịch của bạn…</strong></div>
      ) : errorMessage ? (
        <div className="data-state data-state--error">
          <strong>Chưa tải được lịch</strong>
          <span>{errorMessage}</span>
          <button className="secondary-button" type="button" onClick={onRetry}>Thử lại</button>
        </div>
      ) : items.length === 0 ? (
        <div className="data-state my-shifts-empty">
          <strong>Bạn chưa đặt ca nào</strong>
          <span>Khi đặt ca đầu tiên, lịch làm sẽ xuất hiện ở đây.</span>
          <button className="primary-button" type="button" onClick={onBrowse}>Xem ca đang mở</button>
        </div>
      ) : (
        <div className="my-shifts-list">
          {items.map((item) => {
            const action = getWorkerShiftAction({
              shift: item.shift,
              booking: item.booking,
              now,
            })
            const cancellation = getWorkerCancellationState({
              shift: item.shift,
              booking: item.booking,
              now,
            })
            const trustAction = getTrustActionState({
              bookingStatus: item.booking.status,
              trust: item.booking.trust,
              now,
            })
            const statusModifier = item.booking.checkedOutAt ? 'checked_out' : item.booking.status

            return (
              <article className="my-shift-card" key={item.booking.id}>
                <button
                  className="my-shift-card__main"
                  type="button"
                  onClick={() => onOpenShift(item)}
                >
                  <div className="my-shift-card__top">
                    <span className={`booking-status booking-status--${statusModifier}`}>
                      {getBookingStatusLabel(item.booking)}
                    </span>
                    <span>{item.business.name}</span>
                  </div>
                  <h2>{item.shift.title}</h2>
                  <div className="my-shift-card__facts">
                    <span>{formatShiftDate(item.shift.startsAt)}</span>
                    <span>{formatShiftTimeRange(item.shift)}</span>
                    <strong>{formatVnd(item.shift.payAmountVnd)}</strong>
                  </div>
                  <p>{item.shift.address}</p>
                </button>

                <div className={`my-shift-card__next${action.kind !== 'none' ? ' my-shift-card__next--active' : ''}`}>
                  <div>
                    <span>Bước tiếp theo</span>
                    <strong>{action.label}</strong>
                    <p>{action.hint}</p>
                  </div>
                  <div className="my-shift-card__actions">
                    {cancellation.allowed ? (
                      <button
                        className="text-danger-button"
                        type="button"
                        onClick={() => onCancel(item)}
                      >
                        Huỷ ca đã đặt
                      </button>
                    ) : null}
                    {action.kind !== 'none' ? (
                      <button
                        className="primary-button my-shift-card__action"
                        type="button"
                        onClick={() => onAttendanceAction(item)}
                      >
                        {action.label}
                      </button>
                    ) : null}
                  </div>
                </div>

                {item.booking.status === 'completed' || trustAction.canReport || item.booking.trust?.hasReport ? (
                  <div className="trust-action-row trust-action-row--worker">
                    <div>
                      <strong>{item.booking.status === 'completed' ? 'Phản hồi sau ca' : 'An toàn & hỗ trợ'}</strong>
                      <span>
                        {item.booking.status === 'completed'
                          ? 'Đánh giá nơi làm việc hoặc báo vấn đề nếu cần.'
                          : 'Nếu nơi làm việc yêu cầu chuyển tiền, đặt cọc hoặc có điều bất thường, hãy báo cho ShiftHuế.'}
                      </span>
                    </div>
                    <div className="trust-action-row__buttons">
                      {item.booking.status === 'completed' && trustAction.canReview ? (
                        <button className="secondary-button" type="button" onClick={() => onReview(item)}>
                          {item.booking.trust?.review ? trustAction.reviewLabel : 'Đánh giá nơi làm việc'}
                        </button>
                      ) : item.booking.status === 'completed' && item.booking.trust?.review ? (
                        <span className="trust-action-row__submitted">{trustAction.reviewLabel}</span>
                      ) : null}
                      {trustAction.canReport ? (
                        <button className="secondary-button" type="button" onClick={() => onReport(item)}>
                          Báo vấn đề
                        </button>
                      ) : (
                        <span className="trust-action-row__submitted">{trustAction.reportLabel}</span>
                      )}
                    </div>
                  </div>
                ) : null}
              </article>
            )
          })}
        </div>
      )}
    </main>
  )
}
