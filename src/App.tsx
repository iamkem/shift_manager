import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AccountHub } from './components/AccountHub.tsx'
import { WorkerProfileEditor } from './components/WorkerProfileEditor.tsx'
import { fetchMyAccountSummary } from './data/accountData.ts'
import { AdminBusinessVerificationCase } from './components/AdminBusinessVerificationCase.tsx'
import { AdminBusinessVerificationList } from './components/AdminBusinessVerificationList.tsx'
import { AdminMfaGate } from './components/AdminMfaGate.tsx'
import { AttendanceActionModal } from './components/AttendanceActionModal.tsx'
import { AuthModal, type AuthPresentationContext } from './components/AuthModal.tsx'
import { BookingModal } from './components/BookingModal.tsx'
import { BusinessCompletionModal } from './components/BusinessCompletionModal.tsx'
import { BusinessCreateModal } from './components/BusinessCreateModal.tsx'
import { BusinessDashboard } from './components/BusinessDashboard.tsx'
import { BusinessInviteModal } from './components/BusinessInviteModal.tsx'
import { BusinessOnboarding } from './components/BusinessOnboarding.tsx'
import { BusinessRoster } from './components/BusinessRoster.tsx'
import { BusinessWorkerProfile } from './components/BusinessWorkerProfile.tsx'
import { BusinessShiftEditor } from './components/BusinessShiftEditor.tsx'
import type { ShiftImageChange } from './components/ShiftImageControl.tsx'
import { BusinessTeamActionModal, type BusinessTeamAction } from './components/BusinessTeamActionModal.tsx'
import { BusinessTeamPanel } from './components/BusinessTeamPanel.tsx'
import { BusinessVerificationForm } from './components/BusinessVerificationForm.tsx'
import { BusinessVerificationPanel } from './components/BusinessVerificationPanel.tsx'
import { CancellationModal } from './components/CancellationModal.tsx'
import { NoShowModal } from './components/NoShowModal.tsx'
import { NotificationBell } from './components/NotificationBell.tsx'
import { NotificationCenter } from './components/NotificationCenter.tsx'
import { PublicHome } from './components/PublicHome.tsx'
import { SupportPage } from './components/SupportPage.tsx'
import { WorkplaceEditor } from './components/WorkplaceEditor.tsx'
import { WorkplaceProfile } from './components/WorkplaceProfile.tsx'
import { WorkplaceIdentity } from './components/WorkplaceIdentity.tsx'
import { WorkplaceMapPreview } from './components/WorkplaceMapPreview.tsx'
import { MarketplaceImage } from './components/MarketplaceImage.tsx'
import { UnverifiedBookingModal } from './components/UnverifiedBookingModal.tsx'
import { UnverifiedWorkplaceNotice } from './components/UnverifiedWorkplaceNotice.tsx'
import { PushPrompt } from './components/PushPrompt.tsx'
import { PhoneVerificationModal } from './components/PhoneVerificationModal.tsx'
import { ReportModal } from './components/ReportModal.tsx'
import { ReviewModal } from './components/ReviewModal.tsx'
import { ShiftBrowseSection, type ShiftBrowseCopy } from './components/ShiftBrowseSection.tsx'
import { ShiftShareButton } from './components/ShiftShareButton.tsx'
import {
  cancelBusinessShift,
  clearShiftImage,
  completeBusinessBooking,
  fetchBusinessRoster,
  fetchBusinessShifts,
  fetchMyBusinesses,
  getBusinessErrorMessage,
  getBusinessShiftPublishIssue,
  markBusinessNoShow,
  saveBusinessShift,
  uploadShiftImage,
  type BusinessMembership,
  type BusinessRosterItem,
  type BusinessShiftPublishIssue,
  type BusinessShiftSummary,
} from './data/businessData.ts'
import { trackAnalyticsEventBestEffort } from './data/analyticsData.ts'
import {
  clearWorkerAvatar,
  createWorkerAvatarSignedUrl,
  fetchMyWorkerProfile,
  fetchWorkerProfileForBusiness,
  getWorkerProfileErrorMessage,
  saveMyWorkerProfile,
  uploadWorkerAvatar,
} from './data/workerProfileData.ts'
import { getMarketplaceMediaPublicUrl } from './lib/marketplaceMedia.ts'
import {
  fetchMyNotifications,
  fetchUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
} from './data/notificationData.ts'
import {
  createAdminEvidencePreview,
  createAdminVerificationFlag,
  fetchAdminContext,
  fetchAdminSecurityAlerts,
  fetchAdminVerificationCase,
  fetchAdminVerificationCases,
  getAdminVerificationErrorMessage,
  putAdminVerificationUnderReview,
  rejectAdminVerification,
  reopenAdminVerification,
  requestAdminVerificationInfo,
  resolveAdminVerificationFlag,
  restoreAdminBusinessMarketplace,
  restrictAdminBusinessMarketplace,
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
  fetchBusinessWorkplaceProfile,
  fetchPublicWorkplace,
  fetchPublicWorkplaceOpenShifts,
  getWorkplaceProfileErrorMessage,
  removeWorkplaceMedia,
  saveBusinessWorkplaceProfile,
  uploadWorkplaceMedia,
  type WorkplaceProfileData,
} from './data/workplaceData.ts'
import {
  acknowledgeUnverifiedWorkplace,
  bookShift,
  cancelWorkerBooking,
  checkInBooking,
  checkOutBooking,
  confirmBooking,
  fetchMyBookings,
  fetchOpenShifts,
  OPEN_SHIFT_PAGE_SIZE,
  getAttendanceErrorMessage,
  getBookingErrorMessage,
  getCancellationErrorMessage,
  type MyBookingItem,
  type ShiftFeedItem,
} from './data/supabaseData.ts'
import {
  createBookingReport,
  getTrustErrorMessage,
  reportListing,
  saveBookingReview,
} from './data/trustData.ts'
import { buildAccountActivitySummary, type AccountSummary } from './domain/account.ts'
import {
  canTrackOrganicLandingWithoutFeed,
  getBookingCtaAnalyticsEvent,
  getBusinessCreateStartedAnalyticsEvent,
  getBusinessCreatedAnalyticsEvent,
  getBusinessOnboardingViewedAnalyticsEvent,
  getBusinessShiftEditorViewedAnalyticsEvent,
  getBusinessShiftPublishedAnalyticsEvent,
  getPublicHomeBusinessCtaAnalyticsEvent,
  getPublicHomeWorkerCtaAnalyticsEvent,
  isBusinessValidationRound2Visit,
  isBusinessValidationVisit,
  isFacebookOrganicBusinessVisit,
  resolveRouteAnalyticsEvent,
} from './domain/analytics.ts'
import type {
  AdminSecurityAlert,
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
import type { ShiftBooking } from './domain/models.ts'
import type { BusinessWorkerProfile as BusinessWorkerProfileData, MyWorkerProfile, WorkerProfileValues } from './domain/workerProfile.ts'
import type { WorkplaceMedia, WorkplaceProfileValues } from './domain/workplace.ts'
import type { AppNotification } from './domain/notifications.ts'
import { groupMyShifts, type MyShiftGroupKey } from './domain/myShifts.ts'
import {
  buildAccountUrl,
  buildAccountWorkerProfileUrl,
  buildSupportUrl,
  buildAdminCaseUrl,
  buildAdminQueueUrl,
  buildBusinessDashboardUrl,
  buildBusinessWorkerProfileUrl,
  buildBusinessShiftEditUrl,
  buildBusinessWorkplaceProfileEditUrl,
  buildBusinessShiftNewUrl,
  buildBusinessShiftUrl,
  buildBusinessVerificationUrl,
  buildFeedShiftUrl,
  buildFeedUrl,
  buildMyShiftUrl,
  buildMyShiftsUrl,
  buildWorkplaceUrl,
  getActiveTopbarSection,
  type AdminCaseView,
  type AdminQueueTab,
  type AppRoute,
  type BusinessRouteTab,
  type WorkerJobFilter,
} from './domain/navigation.ts'
import { isUnverifiedWorkplaceAckRequired } from './domain/workplaceAcknowledgement.ts'
import {
  getPhoneRequiredActionLabel,
  isPhoneVerificationRequiredError,
  type PhoneGatedAction,
} from './domain/phoneVerification.ts'
import {
  getTrustActionState,
  listingReportCategories,
  type BookingReviewState,
  type ReviewSentiment,
  type TrustSide,
} from './domain/trust.ts'
import {
  formatDuration,
  formatShiftDate,
  formatShiftTimeRange,
  formatShiftTimeRangeWithDayContext,
  formatVnd,
  jobTypeLabels,
} from './domain/presentation.ts'
import { useAppNavigation } from './hooks/useAppNavigation.ts'
import {
  disablePushForCurrentBrowser,
  enablePushForCurrentBrowser,
  getPushPlatformState,
  isPushPromptSnoozed,
  refreshGrantedPushSubscription,
  registerShiftHueServiceWorker,
  snoozePushPrompt,
} from './lib/pushNotifications.ts'
import { getSupabaseClient, type AppSession } from './lib/supabase.ts'

type ShiftFilter = WorkerJobFilter

interface TrustTarget {
  side: TrustSide
  bookingId: string
  subjectName: string
  shiftTitle: string
  review?: BookingReviewState
}

const NOTIFICATION_PAGE_SIZE = 50

const bookingStatusLabels: Record<ShiftBooking['status'], string> = {
  booked: 'Đã đặt',
  confirmed: 'Đã xác nhận',
  cancelled: 'Đã huỷ',
  checked_in: 'Đã đến nơi',
  completed: 'Hoàn thành',
  no_show: 'Vắng mặt',
}

function getBookingStatusLabel(booking: ShiftBooking) {
  if (booking.checkedOutAt) return 'Đã kết thúc ca'
  if (booking.status === 'cancelled' && booking.cancellationSource === 'worker' && booking.isLateCancellation) {
    return 'Huỷ sát giờ'
  }
  return bookingStatusLabels[booking.status]
}

type AdminRoute = Extract<AppRoute, { kind: 'admin_queue' | 'admin_case' }>

function AdminVerificationArea({
  route,
  navigate,
  replace,
  backOr,
  onVerificationChanged,
}: {
  route: AdminRoute
  navigate: (path: string) => void
  replace: (path: string) => void
  backOr: (fallbackUrl: string) => void
  onVerificationChanged: () => void
}) {
  const caseId = route.kind === 'admin_case' ? route.caseId : null
  const [items, setItems] = useState<AdminVerificationListItem[]>([])
  const [securityAlerts, setSecurityAlerts] = useState<AdminSecurityAlert[]>([])
  const [detail, setDetail] = useState<AdminVerificationCaseDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [securityAlertsError, setSecurityAlertsError] = useState<string | null>(null)
  const [mutationError, setMutationError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submittingCheckKey, setSubmittingCheckKey] = useState<VerificationCheckKey | null>(null)
  const [previewingEvidenceId, setPreviewingEvidenceId] = useState<string | null>(null)

  const refreshList = useCallback(async () => {
    setLoading(true)
    setErrorMessage(null)
    setSecurityAlertsError(null)
    try {
      const [cases, alerts] = await Promise.all([
        fetchAdminVerificationCases(),
        fetchAdminSecurityAlerts(20),
      ])
      setItems(cases)
      setSecurityAlerts(alerts)
    } catch (error) {
      const message = getAdminVerificationErrorMessage(error)
      setErrorMessage(message)
      setSecurityAlertsError(message)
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

  async function handleMarketplaceAction(action: 'restrict' | 'restore', note: string) {
    if (!caseId || !detail) return
    setSubmitting(true)
    setMutationError(null)
    try {
      if (action === 'restrict') await restrictAdminBusinessMarketplace(detail.business.id, note)
      else await restoreAdminBusinessMarketplace(detail.business.id, note)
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

  if (route.kind === 'admin_queue') {
    return (
      <AdminBusinessVerificationList
        items={items}
        securityAlerts={securityAlerts}
        securityAlertsError={securityAlertsError}
        loading={loading}
        errorMessage={errorMessage}
        activeTab={route.tab}
        onTabChange={(tab: AdminQueueTab) => replace(buildAdminQueueUrl(tab))}
        onOpen={(id) => navigate(buildAdminCaseUrl(id, route.tab, 'checks'))}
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
        <button className="secondary-button" type="button" onClick={() => backOr(buildAdminQueueUrl(route.queue))}>Về danh sách</button>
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
      activeTab={route.view}
      onTabChange={(view: AdminCaseView) => replace(buildAdminCaseUrl(route.caseId, route.queue, view))}
      onBack={() => backOr(buildAdminQueueUrl(route.queue))}
      onPreviewEvidence={(evidenceId, path) => void handlePreviewEvidence(evidenceId, path)}
      onSaveCheck={(key, status, note) => void handleCheck(key, status, note)}
      onCreateFlag={(flagType, severity, note) => void handleCreateFlag(flagType, severity, note)}
      onResolveFlag={(flagId, note) => void handleResolveFlag(flagId, note)}
      onDecision={(action, note) => void handleDecision(action, note)}
      onMarketplaceAction={(action, note) => void handleMarketplaceAction(action, note)}
    />
  )
}

export function App() {
  const {
    pathname,
    search,
    route,
    historyOverlay,
    popSequence,
    push: navigate,
    replace,
    backOr,
    pushOverlay,
    clearOverlayEntry,
  } = useAppNavigation()
  const activeTopbarSection = getActiveTopbarSection(route)
  const analyticsRouteKeyRef = useRef<string | null>(null)
  const businessActivationAnalyticsKeyRef = useRef<string | null>(null)
  const publicWorkplaceBusinessIdRef = useRef<string | null>(null)
  const notificationUserIdRef = useRef<string | null>(null)
  const accountSummaryUserIdRef = useRef<string | null>(null)
  const workerProfileUserIdRef = useRef<string | null>(null)
  const businessCreateContinuationRef = useRef<'dashboard' | 'create_shift'>('dashboard')
  const [feedItems, setFeedItems] = useState<ShiftFeedItem[]>([])
  const [feedHasMore, setFeedHasMore] = useState(false)
  const [feedLoadingMore, setFeedLoadingMore] = useState(false)
  const [publicWorkplace, setPublicWorkplace] = useState<WorkplaceProfileData | null>(null)
  const [publicWorkplaceShifts, setPublicWorkplaceShifts] = useState<ShiftFeedItem[]>([])
  const [publicWorkplaceLoading, setPublicWorkplaceLoading] = useState(false)
  const [publicWorkplaceError, setPublicWorkplaceError] = useState<string | null>(null)
  const [myBookings, setMyBookings] = useState<MyBookingItem[]>([])
  const [session, setSession] = useState<AppSession | null>(null)
  const [accountSummary, setAccountSummary] = useState<AccountSummary | null>(null)
  const [accountSummaryLoading, setAccountSummaryLoading] = useState(false)
  const [accountSummaryError, setAccountSummaryError] = useState<string | null>(null)
  const [workerProfile, setWorkerProfile] = useState<MyWorkerProfile | null>(null)
  const [workerProfileAvatarUrl, setWorkerProfileAvatarUrl] = useState<string | null>(null)
  const [workerProfileLoading, setWorkerProfileLoading] = useState(false)
  const [workerProfileSaving, setWorkerProfileSaving] = useState(false)
  const [workerProfileAvatarBusy, setWorkerProfileAvatarBusy] = useState(false)
  const [workerProfileError, setWorkerProfileError] = useState<string | null>(null)
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [notificationUnreadCount, setNotificationUnreadCount] = useState(0)
  const [notificationOpen, setNotificationOpen] = useState(false)
  const [notificationLoading, setNotificationLoading] = useState(false)
  const [notificationLoadingMore, setNotificationLoadingMore] = useState(false)
  const [notificationHasMore, setNotificationHasMore] = useState(false)
  const [notificationError, setNotificationError] = useState<string | null>(null)
  const [pushPlatformState, setPushPlatformState] = useState(() => getPushPlatformState())
  const [pushBusy, setPushBusy] = useState(false)
  const [pushErrorMessage, setPushErrorMessage] = useState<string | null>(null)
  const [pushPromptOpen, setPushPromptOpen] = useState(false)
  const [authReady, setAuthReady] = useState(false)
  const [feedLoading, setFeedLoading] = useState(true)
  const [myBookingsLoading, setMyBookingsLoading] = useState(false)
  const [feedError, setFeedError] = useState<string | null>(null)
  const [myBookingsError, setMyBookingsError] = useState<string | null>(null)
  const [authOpen, setAuthOpen] = useState(false)
  const [authContext, setAuthContext] = useState<AuthPresentationContext>('generic')
  const [phoneGateAction, setPhoneGateAction] = useState<PhoneGatedAction | null>(null)
  const [pendingBooking, setPendingBooking] = useState<ShiftFeedItem | null>(null)
  const [bookingItem, setBookingItem] = useState<ShiftFeedItem | null>(null)
  const [bookingSubmitting, setBookingSubmitting] = useState(false)
  const [bookingError, setBookingError] = useState<string | null>(null)
  const [unverifiedBookingItem, setUnverifiedBookingItem] = useState<ShiftFeedItem | null>(null)
  const [unverifiedBookingSubmitting, setUnverifiedBookingSubmitting] = useState(false)
  const [unverifiedBookingError, setUnverifiedBookingError] = useState<string | null>(null)
  const [attendanceItem, setAttendanceItem] = useState<MyBookingItem | null>(null)
  const [attendanceSubmitting, setAttendanceSubmitting] = useState(false)
  const [attendanceError, setAttendanceError] = useState<string | null>(null)
  const [businessMemberships, setBusinessMemberships] = useState<BusinessMembership[]>([])
  const [businessMembershipsLoading, setBusinessMembershipsLoading] = useState(false)
  const [businessMembershipsResolvedUserId, setBusinessMembershipsResolvedUserId] = useState<string | null>(null)
  const [selectedBusinessId, setSelectedBusinessId] = useState<string | null>(null)
  const [businessShifts, setBusinessShifts] = useState<BusinessShiftSummary[]>([])
  const [businessShiftsBusinessId, setBusinessShiftsBusinessId] = useState<string | null>(null)
  const [businessShiftsLoading, setBusinessShiftsLoading] = useState(false)
  const [businessShiftsError, setBusinessShiftsError] = useState<string | null>(null)
  const [businessWorkplaceProfile, setBusinessWorkplaceProfile] = useState<WorkplaceProfileData | null>(null)
  const [businessWorkplaceProfileLoading, setBusinessWorkplaceProfileLoading] = useState(false)
  const [businessWorkplaceProfileSaving, setBusinessWorkplaceProfileSaving] = useState(false)
  const [businessWorkplaceMediaBusy, setBusinessWorkplaceMediaBusy] = useState(false)
  const [businessWorkplaceProfileError, setBusinessWorkplaceProfileError] = useState<string | null>(null)
  const [businessRoster, setBusinessRoster] = useState<BusinessRosterItem[]>([])
  const [businessRosterLoading, setBusinessRosterLoading] = useState(false)
  const [businessRosterError, setBusinessRosterError] = useState<string | null>(null)
  const [businessWorkerProfile, setBusinessWorkerProfile] = useState<BusinessWorkerProfileData | null>(null)
  const [businessWorkerProfileAvatarUrl, setBusinessWorkerProfileAvatarUrl] = useState<string | null>(null)
  const [businessWorkerProfileLoading, setBusinessWorkerProfileLoading] = useState(false)
  const [businessWorkerProfileError, setBusinessWorkerProfileError] = useState<string | null>(null)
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
  const [businessShiftPublishIssue, setBusinessShiftPublishIssue] = useState<BusinessShiftPublishIssue | null>(null)
  const [businessShiftPublishing, setBusinessShiftPublishing] = useState(false)
  const [businessShiftPublishError, setBusinessShiftPublishError] = useState<string | null>(null)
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
  const [listingReportItem, setListingReportItem] = useState<ShiftFeedItem | null>(null)
  const [listingReportSubmitting, setListingReportSubmitting] = useState(false)
  const [listingReportError, setListingReportError] = useState<string | null>(null)
  const [trustReportSubmitting, setTrustReportSubmitting] = useState(false)
  const [trustReportError, setTrustReportError] = useState<string | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const previousOverlayRef = useRef<string | null>(null)
  const handledPopSequenceRef = useRef(popSequence)
  const pendingOverlayNavigationRef = useRef<{ mode: 'push' | 'replace'; url: string } | null>(null)

  const activeOverlay =
    authOpen ? 'auth'
      : session && phoneGateAction ? 'phone-verification'
        : businessCreateOpen ? 'business-create'
          : businessInviteOpen ? 'business-invite'
            : businessTeamAction ? 'business-team-action'
              : bookingItem ? 'booking'
                : unverifiedBookingItem ? 'unverified-booking'
                  : attendanceItem ? 'attendance'
                  : workerCancellationItem ? 'worker-cancellation'
                    : businessCancellationShift ? 'business-cancellation'
                      : businessNoShowItem ? 'business-no-show'
                        : businessCompletionItem ? 'business-completion'
                          : trustReviewTarget ? 'review'
                            : trustReportTarget ? 'report'
                              : null

  const clearActiveOverlayState = useCallback((overlay: string) => {
    if (overlay === 'auth') setAuthOpen(false)
    if (overlay === 'phone-verification') setPhoneGateAction(null)
    if (overlay === 'business-create') {
      businessCreateContinuationRef.current = 'dashboard'
      setBusinessCreateOpen(false)
      setBusinessCreateError(null)
    }
    if (overlay === 'business-invite') {
      setBusinessInviteOpen(false)
      setBusinessInviteError(null)
    }
    if (overlay === 'business-team-action') {
      setBusinessTeamAction(null)
      setBusinessTeamActionError(null)
    }
    if (overlay === 'booking') {
      setBookingItem(null)
      setBookingError(null)
    }
    if (overlay === 'unverified-booking') {
      setUnverifiedBookingItem(null)
      setUnverifiedBookingError(null)
    }
    if (overlay === 'attendance') {
      setAttendanceItem(null)
      setAttendanceError(null)
    }
    if (overlay === 'worker-cancellation') {
      setWorkerCancellationItem(null)
      setWorkerCancellationError(null)
    }
    if (overlay === 'business-cancellation') {
      setBusinessCancellationShift(null)
      setBusinessCancellationError(null)
    }
    if (overlay === 'business-no-show') {
      setBusinessNoShowItem(null)
      setBusinessNoShowError(null)
    }
    if (overlay === 'business-completion') {
      setBusinessCompletionItem(null)
      setBusinessCompletionError(null)
    }
    if (overlay === 'review') {
      setTrustReviewTarget(null)
      setTrustReviewError(null)
    }
    if (overlay === 'report') {
      setTrustReportTarget(null)
      setTrustReportError(null)
    }
  }, [])

  const closeOverlay = useCallback((overlay: string) => {
    clearActiveOverlayState(overlay)
  }, [clearActiveOverlayState])

  const navigateAfterOverlay = useCallback((mode: 'push' | 'replace', url: string) => {
    if (activeOverlay && historyOverlay === activeOverlay) {
      pendingOverlayNavigationRef.current = { mode, url }
      clearActiveOverlayState(activeOverlay)
      return
    }

    if (activeOverlay) clearActiveOverlayState(activeOverlay)
    if (mode === 'push') navigate(url)
    else replace(url)
  }, [activeOverlay, clearActiveOverlayState, historyOverlay, navigate, replace])

  useEffect(() => {
    const previousOverlay = previousOverlayRef.current
    if (previousOverlay === activeOverlay) return

    previousOverlayRef.current = activeOverlay
    if (activeOverlay) {
      pushOverlay(activeOverlay)
    } else if (previousOverlay) {
      clearOverlayEntry(previousOverlay)
    }
  }, [activeOverlay, clearOverlayEntry, pushOverlay])

  useEffect(() => {
    if (handledPopSequenceRef.current === popSequence) return
    handledPopSequenceRef.current = popSequence

    const pendingNavigation = pendingOverlayNavigationRef.current
    if (pendingNavigation && !historyOverlay) {
      pendingOverlayNavigationRef.current = null
      if (pendingNavigation.mode === 'push') navigate(pendingNavigation.url)
      else replace(pendingNavigation.url)
      return
    }

    if (activeOverlay && historyOverlay !== activeOverlay) {
      clearActiveOverlayState(activeOverlay)
    }
  }, [activeOverlay, clearActiveOverlayState, historyOverlay, navigate, popSequence, replace])

  const refreshFeed = useCallback(async () => {
    setFeedLoading(true)
    setFeedError(null)
    try {
      const page = await fetchOpenShifts(0)
      setFeedItems(page)
      setFeedHasMore(page.length === OPEN_SHIFT_PAGE_SIZE)
    } catch {
      setFeedError('Chưa tải được danh sách ca. Vui lòng thử lại sau một chút.')
    } finally {
      setFeedLoading(false)
    }
  }, [])

  const loadMoreFeed = useCallback(async () => {
    setFeedLoadingMore(true)
    try {
      const page = await fetchOpenShifts(feedItems.length)
      setFeedItems((current) => {
        const seen = new Set(current.map((item) => item.shift.id))
        const next = page.filter((item) => !seen.has(item.shift.id))
        return [...current, ...next]
      })
      setFeedHasMore(page.length === OPEN_SHIFT_PAGE_SIZE)
    } catch {
      setFeedError('Chưa tải được thêm ca. Vui lòng thử lại sau một chút.')
    } finally {
      setFeedLoadingMore(false)
    }
  }, [feedItems.length])

  const refreshPublicWorkplace = useCallback(async (businessId: string) => {
    publicWorkplaceBusinessIdRef.current = businessId
    setPublicWorkplaceLoading(true)
    setPublicWorkplaceError(null)
    try {
      const [profile, shifts] = await Promise.all([
        fetchPublicWorkplace(businessId),
        fetchPublicWorkplaceOpenShifts(businessId),
      ])
      if (publicWorkplaceBusinessIdRef.current !== businessId) return
      setPublicWorkplace(profile)
      setPublicWorkplaceShifts(shifts)
    } catch {
      if (publicWorkplaceBusinessIdRef.current !== businessId) return
      setPublicWorkplace(null)
      setPublicWorkplaceShifts([])
      setPublicWorkplaceError('Chưa tải được nơi làm việc. Vui lòng thử lại.')
    } finally {
      if (publicWorkplaceBusinessIdRef.current === businessId) setPublicWorkplaceLoading(false)
    }
  }, [])

  const refreshMyBookings = useCallback(async () => {
    setMyBookingsLoading(true)
    setMyBookingsError(null)
    try {
      setMyBookings(await fetchMyBookings())
    } catch {
      setMyBookingsError('Vui lòng thử lại sau một chút.')
    } finally {
      setMyBookingsLoading(false)
    }
  }, [])

  const refreshAccountSummary = useCallback(async () => {
    const requestUserId = accountSummaryUserIdRef.current
    if (!requestUserId) return

    setAccountSummaryLoading(true)
    setAccountSummaryError(null)
    try {
      const summary = await fetchMyAccountSummary()
      if (accountSummaryUserIdRef.current !== requestUserId) return
      setAccountSummary(summary)
    } catch {
      if (accountSummaryUserIdRef.current === requestUserId) {
        setAccountSummaryError('Chưa tải được hoạt động làm ca. Vui lòng thử lại.')
      }
    } finally {
      if (accountSummaryUserIdRef.current === requestUserId) setAccountSummaryLoading(false)
    }
  }, [])

  const refreshWorkerProfile = useCallback(async () => {
    const requestUserId = workerProfileUserIdRef.current
    if (!requestUserId) return

    setWorkerProfileLoading(true)
    setWorkerProfileError(null)
    try {
      const profile = await fetchMyWorkerProfile()
      if (workerProfileUserIdRef.current !== requestUserId) return

      let avatarUrl: string | null = null
      if (profile.avatarPath) {
        try {
          avatarUrl = await createWorkerAvatarSignedUrl(profile.avatarPath)
        } catch {
          avatarUrl = null
        }
      }
      if (workerProfileUserIdRef.current !== requestUserId) return

      setWorkerProfile(profile)
      setWorkerProfileAvatarUrl(avatarUrl)
    } catch (error) {
      if (workerProfileUserIdRef.current !== requestUserId) return
      setWorkerProfile(null)
      setWorkerProfileAvatarUrl(null)
      setWorkerProfileError(getWorkerProfileErrorMessage(error))
    } finally {
      if (workerProfileUserIdRef.current === requestUserId) setWorkerProfileLoading(false)
    }
  }, [])

  const refreshBusinessMemberships = useCallback(async (requestUserId?: string) => {
    if (requestUserId) setBusinessMembershipsResolvedUserId(null)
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
      if (requestUserId) setBusinessMembershipsResolvedUserId(requestUserId)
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
      const shifts = await fetchBusinessShifts(businessId)
      setBusinessShifts(shifts)
      setBusinessShiftsBusinessId(businessId)
      return shifts
    } catch (error) {
      setBusinessShifts([])
      setBusinessShiftsBusinessId(businessId)
      setBusinessShiftsError(getBusinessErrorMessage(error))
      return []
    } finally {
      setBusinessShiftsLoading(false)
    }
  }, [])

  const refreshBusinessWorkplaceProfile = useCallback(async (businessId: string) => {
    setBusinessWorkplaceProfileLoading(true)
    setBusinessWorkplaceProfileError(null)
    try {
      const profile = await fetchBusinessWorkplaceProfile(businessId)
      setBusinessWorkplaceProfile(profile)
      if (!profile) setBusinessWorkplaceProfileError('Không tìm thấy thông tin nơi làm việc này.')
      return profile
    } catch (error) {
      setBusinessWorkplaceProfile(null)
      setBusinessWorkplaceProfileError(getWorkplaceProfileErrorMessage(error))
      return null
    } finally {
      setBusinessWorkplaceProfileLoading(false)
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

  const refreshBusinessWorkerProfile = useCallback(async (businessId: string, workerId: string) => {
    setBusinessWorkerProfileLoading(true)
    setBusinessWorkerProfileError(null)
    try {
      const profile = await fetchWorkerProfileForBusiness(businessId, workerId)
      let avatarUrl: string | null = null
      if (profile.avatarPath) {
        try {
          avatarUrl = await createWorkerAvatarSignedUrl(profile.avatarPath)
        } catch {
          avatarUrl = null
        }
      }
      setBusinessWorkerProfile(profile)
      setBusinessWorkerProfileAvatarUrl(avatarUrl)
    } catch (error) {
      setBusinessWorkerProfile(null)
      setBusinessWorkerProfileAvatarUrl(null)
      setBusinessWorkerProfileError(getWorkerProfileErrorMessage(error))
    } finally {
      setBusinessWorkerProfileLoading(false)
    }
  }, [])

  const refreshNotificationUnreadCount = useCallback(async () => {
    const requestUserId = notificationUserIdRef.current
    if (!requestUserId) return null

    try {
      const count = await fetchUnreadNotificationCount()
      if (notificationUserIdRef.current !== requestUserId) return null
      setNotificationUnreadCount(Math.max(count, 0))
      return count
    } catch {
      return null
    }
  }, [])

  const refreshNotificationFirstPage = useCallback(async () => {
    const requestUserId = notificationUserIdRef.current
    if (!requestUserId) return

    setNotificationLoading(true)
    setNotificationError(null)
    try {
      const items = await fetchMyNotifications(50)
      if (notificationUserIdRef.current !== requestUserId) return
      setNotifications(items)
      setNotificationHasMore(items.length === NOTIFICATION_PAGE_SIZE)
    } catch {
      if (notificationUserIdRef.current === requestUserId) {
        setNotificationError('Chưa tải được thông báo. Vui lòng thử lại.')
      }
    } finally {
      if (notificationUserIdRef.current === requestUserId) setNotificationLoading(false)
    }
  }, [])

  const maybeShowPushPrompt = useCallback(() => {
    const userId = session?.user.id
    if (!userId || isPushPromptSnoozed(userId)) return

    const state = getPushPlatformState()
    setPushPlatformState(state)
    if (!state.supported || state.needsIosInstall || state.permission !== 'default') return

    setPushErrorMessage(null)
    setPushPromptOpen(true)
  }, [session?.user.id])

  useEffect(() => {
    void registerShiftHueServiceWorker().catch(() => {
      // Push support is optional; core ShiftHuế flows must remain available.
    })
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
        if (_event === 'SIGNED_IN' && nextSession) {
          trackAnalyticsEventBestEffort({ eventName: 'auth_signed_in' })
        }
      }).data.subscription
    } catch {
      setAuthReady(true)
      setFeedError('ShiftHuế chưa kết nối được lúc này. Vui lòng thử lại sau.')
      setFeedLoading(false)
    }

    return () => subscription?.unsubscribe()
  }, [refreshFeed])

  useEffect(() => {
    if (route.kind !== 'workplace_profile') {
      publicWorkplaceBusinessIdRef.current = null
      setPublicWorkplace(null)
      setPublicWorkplaceShifts([])
      setPublicWorkplaceLoading(false)
      setPublicWorkplaceError(null)
      return
    }

    void refreshPublicWorkplace(route.businessId)
  }, [refreshPublicWorkplace, route])

  useEffect(() => {
    const userId = session?.user.id ?? null
    const accountChanged = accountSummaryUserIdRef.current !== userId
    accountSummaryUserIdRef.current = userId

    if (accountChanged) {
      setAccountSummary(null)
      setAccountSummaryLoading(false)
      setAccountSummaryError(null)
    }

    if (!userId || route.kind !== 'account') return
    void refreshAccountSummary()
  }, [refreshAccountSummary, route.kind, session?.user.id])

  useEffect(() => {
    const userId = session?.user.id ?? null
    const accountChanged = workerProfileUserIdRef.current !== userId
    workerProfileUserIdRef.current = userId

    if (accountChanged) {
      setWorkerProfile(null)
      setWorkerProfileAvatarUrl(null)
      setWorkerProfileLoading(false)
      setWorkerProfileSaving(false)
      setWorkerProfileAvatarBusy(false)
      setWorkerProfileError(null)
    }

    if (!userId || route.kind !== 'account_worker_profile') {
      setWorkerProfileAvatarUrl(null)
      return
    }

    void refreshWorkerProfile()
  }, [refreshWorkerProfile, route.kind, session?.user.id])

  useEffect(() => {
    notificationUserIdRef.current = session?.user.id ?? null

    if (!session) {
      setNotifications([])
      setNotificationUnreadCount(0)
      setNotificationOpen(false)
      setNotificationLoading(false)
      setNotificationLoadingMore(false)
      setNotificationHasMore(false)
      setNotificationError(null)
      return undefined
    }

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'hidden') return
      void refreshNotificationUnreadCount()
    }

    refreshWhenVisible()
    const intervalId = window.setInterval(refreshWhenVisible, 60_000)
    window.addEventListener('focus', refreshWhenVisible)

    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('focus', refreshWhenVisible)
    }
  }, [refreshNotificationUnreadCount, session?.user.id])

  useEffect(() => {
    const state = getPushPlatformState()
    setPushPlatformState(state)
    setPushPromptOpen(false)
    setPushErrorMessage(null)

    if (!session) return undefined

    const publicKey = import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY?.trim()
    if (!publicKey || !state.supported || state.needsIosInstall || state.permission !== 'granted') {
      return undefined
    }

    let active = true
    void refreshGrantedPushSubscription(publicKey)
      .then(() => {
        if (active) setPushPlatformState(getPushPlatformState())
      })
      .catch(() => {
        // Existing permission can remain granted even if subscription refresh is temporarily unavailable.
      })

    return () => {
      active = false
    }
  }, [session?.user.id])

  useEffect(() => {
    if (!session || !('serviceWorker' in navigator)) return undefined

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type !== 'shifthue:notification-received') return
      void refreshNotificationUnreadCount()
      if (notificationOpen) void refreshNotificationFirstPage()
    }

    navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage)
    return () => navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage)
  }, [
    notificationOpen,
    refreshNotificationFirstPage,
    refreshNotificationUnreadCount,
    session?.user.id,
  ])

  useEffect(() => {
    setNotificationOpen(false)
  }, [pathname])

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
      setBusinessMembershipsResolvedUserId(null)
      setSelectedBusinessId(null)
      setBusinessShifts([])
      setBusinessShiftsBusinessId(null)
      setBusinessWorkplaceProfile(null)
      setBusinessWorkplaceProfileError(null)
      setBusinessRoster([])
      setIncomingBusinessInvites([])
      setBusinessTeam([])
      setBusinessPendingInvites([])
      return
    }

    void Promise.all([
      refreshMyBookings(),
      refreshBusinessMemberships(session.user.id),
      refreshIncomingBusinessInvites(),
    ])
  }, [refreshBusinessMemberships, refreshIncomingBusinessInvites, refreshMyBookings, session])

  const isBusinessDashboardRoute = route.kind === 'business_entry' || route.kind === 'business_dashboard'
  const isBusinessWorkplaceProfileEditRoute = route.kind === 'business_workplace_profile_edit'
  const isBusinessVerificationRoute = route.kind === 'business_verification' || route.kind === 'legacy_business_verification'
  const isBusinessCreateRoute = route.kind === 'business_shift_new' || route.kind === 'legacy_business_shift_new'
  const businessEditShiftId = route.kind === 'business_shift_edit' || route.kind === 'legacy_business_shift_edit'
    ? route.shiftId
    : null
  const businessRosterShiftId = route.kind === 'business_shift' || route.kind === 'legacy_business_shift'
    ? route.shiftId
    : null
  const businessContextShiftId = businessEditShiftId ?? businessRosterShiftId
  const routeBusinessId = route.kind === 'business_dashboard'
    || route.kind === 'business_workplace_profile_edit'
    || route.kind === 'business_worker_profile'
    || route.kind === 'business_verification'
    || route.kind === 'business_shift_new'
    || route.kind === 'business_shift'
    || route.kind === 'business_shift_edit'
    ? route.businessId
    : null
  const businessRouteTab: BusinessRouteTab = route.kind === 'business_dashboard'
    || route.kind === 'business_workplace_profile_edit'
    || route.kind === 'business_worker_profile'
    || route.kind === 'business_verification'
    || route.kind === 'business_shift_new'
    || route.kind === 'business_shift'
    || route.kind === 'business_shift_edit'
    ? route.tab
    : 'active'
  const businessCreateShiftIntent =
    new URLSearchParams(search).get('intent') === 'create_shift'

  const operatorMemberships = useMemo(
    () => filterBusinessOperatorMemberships(businessMemberships),
    [businessMemberships],
  )
  const accountActivitySummary = useMemo(
    () => buildAccountActivitySummary(myBookings, operatorMemberships),
    [myBookings, operatorMemberships],
  )
  const accountNotificationStatus: 'enabled' | 'disabled' | undefined =
    !pushPlatformState.supported || pushPlatformState.needsIosInstall
      ? undefined
      : pushPlatformState.permission === 'granted'
        ? 'enabled'
        : 'disabled'

  const selectedBusinessMembership = useMemo(() => {
    const targetBusinessId = routeBusinessId ?? selectedBusinessId
    const exactMembership = targetBusinessId
      ? operatorMemberships.find((membership) => membership.business.id === targetBusinessId)
      : undefined

    if (exactMembership) return exactMembership
    if (routeBusinessId) return undefined
    return operatorMemberships[0]
  }, [operatorMemberships, routeBusinessId, selectedBusinessId])
  const currentBusinessId = selectedBusinessMembership?.business.id ?? null

  const selectedBusinessCapabilities = useMemo(
    () => selectedBusinessMembership
      ? getBusinessCapabilities({
          memberRole: selectedBusinessMembership.memberRole,
          marketplaceStatus: selectedBusinessMembership.business.marketplaceStatus ?? 'active',
        })
      : null,
    [selectedBusinessMembership],
  )

  useEffect(() => {
    if (routeBusinessId && selectedBusinessMembership && selectedBusinessId !== routeBusinessId) {
      setSelectedBusinessId(routeBusinessId)
    }
  }, [routeBusinessId, selectedBusinessId, selectedBusinessMembership])

  useEffect(() => {
    if (
      !session
      || businessMembershipsLoading
      || businessMembershipsResolvedUserId !== session.user.id
    ) return

    if (route.kind === 'business_entry' && operatorMemberships.length > 0) {
      const preferredBusinessId = selectedBusinessId
        && operatorMemberships.some((membership) => membership.business.id === selectedBusinessId)
        ? selectedBusinessId
        : operatorMemberships[0].business.id

      if (businessCreateShiftIntent) {
        replace('/business')
        openBusinessShiftNew(preferredBusinessId)
      } else {
        replace(buildBusinessDashboardUrl(preferredBusinessId))
      }
      return
    }

    if (
      route.kind === 'business_entry'
      && operatorMemberships.length === 0
      && businessCreateShiftIntent
      && !businessCreateOpen
    ) {
      openBusinessCreate('public_intent')
      replace('/business')
      return
    }

    if (route.kind === 'legacy_business_verification' && currentBusinessId) {
      replace(buildBusinessVerificationUrl(currentBusinessId))
      return
    }

    if (route.kind === 'legacy_business_shift_new' && currentBusinessId) {
      replace(buildBusinessShiftNewUrl(currentBusinessId))
    }
  }, [
    businessCreateOpen,
    businessCreateShiftIntent,
    businessMembershipsLoading,
    businessMembershipsResolvedUserId,
    currentBusinessId,
    operatorMemberships,
    replace,
    route,
    selectedBusinessId,
    session,
  ])

  useEffect(() => {
    let key: string | null = null
    let event:
      | ReturnType<typeof getBusinessOnboardingViewedAnalyticsEvent>
      | ReturnType<typeof getBusinessShiftEditorViewedAnalyticsEvent>
      | null = null

    if (
      session
      && !businessMembershipsLoading
      && businessMembershipsResolvedUserId === session.user.id
      && route.kind === 'business_entry'
      && operatorMemberships.length === 0
    ) {
      key = 'business:onboarding'
      event = getBusinessOnboardingViewedAnalyticsEvent()
    } else if (session && route.kind === 'business_shift_new' && currentBusinessId) {
      key = `business:shift-new:${currentBusinessId}`
      event = getBusinessShiftEditorViewedAnalyticsEvent()
    }

    if (key === businessActivationAnalyticsKeyRef.current) return
    businessActivationAnalyticsKeyRef.current = key
    if (event) trackAnalyticsEventBestEffort(event)
  }, [
    businessMembershipsLoading,
    businessMembershipsResolvedUserId,
    currentBusinessId,
    operatorMemberships.length,
    route.kind,
    session,
  ])

  useEffect(() => {
    if (
      !session
      || !currentBusinessId
      || activeTopbarSection !== 'business'
      || !selectedBusinessCapabilities?.canOperate
    ) return
    void refreshBusinessShifts(currentBusinessId)
  }, [
    activeTopbarSection,
    currentBusinessId,
    refreshBusinessShifts,
    selectedBusinessCapabilities?.canOperate,
    session,
  ])

  useEffect(() => {
    if (route.kind !== 'business_workplace_profile_edit') {
      setBusinessWorkplaceProfile(null)
      setBusinessWorkplaceProfileError(null)
      return
    }
    if (!session || !currentBusinessId || !selectedBusinessCapabilities?.canOperate) return
    void refreshBusinessWorkplaceProfile(currentBusinessId)
  }, [
    currentBusinessId,
    refreshBusinessWorkplaceProfile,
    route.kind,
    selectedBusinessCapabilities?.canOperate,
    session,
  ])

  useEffect(() => {
    if (
      !currentBusinessId
      || businessShiftsBusinessId !== currentBusinessId
      || businessShiftsLoading
    ) return

    if (route.kind === 'legacy_business_shift' || route.kind === 'legacy_business_shift_edit') {
      const shift = businessShifts.find((item) => item.shift.id === route.shiftId)
      if (!shift) return

      if (route.kind === 'legacy_business_shift_edit') {
        replace(buildBusinessShiftEditUrl(currentBusinessId, route.shiftId))
      } else {
        replace(buildBusinessShiftUrl(currentBusinessId, route.shiftId))
      }
    }
  }, [
    businessShifts,
    businessShiftsBusinessId,
    businessShiftsLoading,
    currentBusinessId,
    replace,
    route,
  ])

  useEffect(() => {
    if (!session || !businessRosterShiftId || !selectedBusinessCapabilities?.canOperate) {
      setBusinessRoster([])
      return
    }
    void refreshBusinessRoster(businessRosterShiftId)
  }, [businessRosterShiftId, refreshBusinessRoster, selectedBusinessCapabilities?.canOperate, session])

  useEffect(() => {
    if (route.kind !== 'business_worker_profile') {
      setBusinessWorkerProfile(null)
      setBusinessWorkerProfileAvatarUrl(null)
      setBusinessWorkerProfileError(null)
      return
    }
    if (!session || !selectedBusinessCapabilities?.canOperate) return
    void refreshBusinessWorkerProfile(route.businessId, route.workerId)
  }, [refreshBusinessWorkerProfile, route, selectedBusinessCapabilities?.canOperate, session])

  useEffect(() => {
    if (!session || !currentBusinessId || !selectedBusinessCapabilities?.canManageTeam) {
      setBusinessTeam([])
      setBusinessPendingInvites([])
      setBusinessTeamError(null)
      return
    }

    void refreshBusinessTeamData(currentBusinessId)
  }, [currentBusinessId, refreshBusinessTeamData, selectedBusinessCapabilities?.canManageTeam, session])

  useEffect(() => {
    if (!session || !currentBusinessId || selectedBusinessMembership?.memberRole !== 'owner') {
      setBusinessVerificationContext(null)
      setBusinessVerificationError(null)
      return
    }

    void refreshBusinessVerification(currentBusinessId)
  }, [currentBusinessId, refreshBusinessVerification, selectedBusinessMembership?.memberRole, session])

  const currentBusinessShifts = useMemo(
    () => currentBusinessId && businessShiftsBusinessId === currentBusinessId ? businessShifts : [],
    [businessShifts, businessShiftsBusinessId, currentBusinessId],
  )

  const selectedBusinessShift = useMemo(
    () => businessContextShiftId
      ? currentBusinessShifts.find((item) => item.shift.id === businessContextShiftId)
      : undefined,
    [businessContextShiftId, currentBusinessShifts],
  )

  const selectedItem = useMemo(() => {
    if (route.kind === 'feed_shift') {
      return feedItems.find((item) => item.shift.id === route.shiftId)
        ?? myBookings.find((item) => item.shift.id === route.shiftId)
    }
    if (route.kind === 'my_shift') {
      return myBookings.find((item) => item.shift.id === route.shiftId)
    }
    return undefined
  }, [feedItems, myBookings, route])

  const analyticsAudience = !authReady
    ? 'unknown'
    : session
      ? 'authenticated'
      : 'anonymous'

  useEffect(() => {
    const resolved = resolveRouteAnalyticsEvent({
      previousKey: analyticsRouteKeyRef.current,
      pathname,
      // Only anonymous Organic Business visits can be counted before Worker feed readiness.
      feedReady: (!feedLoading && !feedError) || canTrackOrganicLandingWithoutFeed({
        href: window.location.href,
        pathname,
        audience: analyticsAudience,
      }),
      shiftId: selectedItem?.shift.id,
      audience: analyticsAudience,
    })

    analyticsRouteKeyRef.current = resolved.nextKey
    if (resolved.event) trackAnalyticsEventBestEffort(resolved.event)
  }, [analyticsAudience, feedError, feedLoading, pathname, selectedItem?.shift.id])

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

  function openBusinessShiftNew(businessId: string) {
    setSelectedBusinessId(businessId)
    setBusinessShiftEditorError(null)
    setBusinessShiftPublishIssue(null)
    navigateAfterOverlay('push', buildBusinessShiftNewUrl(businessId, businessRouteTab))
  }

  async function performPhoneGatedAction(action: PhoneGatedAction) {
    if (action.kind === 'book_shift') {
      const item = feedItems.find((candidate) => candidate.shift.id === action.shiftId)
      if (item) {
        setBookingError(null)
        setBookingItem(item)
      }
      return
    }

    if (action.kind === 'verify_phone') return

    if (action.kind === 'open_business_verification') {
      setBusinessVerificationLoading(true)
      setBusinessVerificationError(null)
      try {
        const context = await ensureAndFetchBusinessVerificationContext(action.businessId)
        setSelectedBusinessId(action.businessId)
        setBusinessVerificationContext(context)
        navigateAfterOverlay('push', buildBusinessVerificationUrl(action.businessId, businessRouteTab))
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

  function openGenericAuth() {
    setAuthContext('generic')
    setAuthOpen(true)
  }

  function openBusinessAuth() {
    setAuthContext('business')
    setAuthOpen(true)
  }

  function handleBusinessIntent() {
    navigate('/business')
    if (!session) openBusinessAuth()
  }

  function openBusinessCreate(source: 'generic' | 'public_intent') {
    businessCreateContinuationRef.current = source === 'public_intent' ? 'create_shift' : 'dashboard'
    trackAnalyticsEventBestEffort(getBusinessCreateStartedAnalyticsEvent())
    setBusinessCreateError(null)
    setBusinessCreateOpen(true)
  }

  function handlePublicWorkerCta() {
    trackAnalyticsEventBestEffort(getPublicHomeWorkerCtaAnalyticsEvent())
    const section = document.getElementById('public-open-shifts')
    if (!section) return
    const heading = section.querySelector<HTMLElement>('h2')
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
    heading?.focus({ preventScroll: true })
  }

  function handlePublicBusinessIntent() {
    trackAnalyticsEventBestEffort(getPublicHomeBusinessCtaAnalyticsEvent())
    navigate('/business?intent=create_shift')
    if (!session) openBusinessAuth()
  }

  async function requestPhoneGatedAction(action: PhoneGatedAction) {
    if (!session) {
      if (action.kind === 'book_shift') {
        const item = feedItems.find((candidate) => candidate.shift.id === action.shiftId)
        if (item) setPendingBooking(item)
        setAuthContext('book_shift')
      } else {
        setAuthContext('generic')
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

    try {
      const { data } = await getSupabaseClient().auth.getSession()
      if (data.session) setSession(data.session)
    } catch {
      // The server-side gate reads auth.users directly; session refresh is best-effort UX state.
    }

    await refreshBusinessMemberships()
    if (!action) return
    setPhoneGateAction(null)
    await performPhoneGatedAction(action)
  }

  useEffect(() => {
    if (!session || !pendingBooking) return

    const item = pendingBooking
    setPendingBooking(null)
    void requestPhoneGatedAction({ kind: 'book_shift', shiftId: item.shift.id })
  }, [session?.user.id, pendingBooking])

  useEffect(() => {
    setUnverifiedBookingItem(null)
    setUnverifiedBookingError(null)
  }, [session?.user.id])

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
      maybeShowPushPrompt()
      setBookingItem(null)
    } catch (error) {
      if (isPhoneVerificationRequiredError(error)) {
        setBookingError(null)
        setBookingItem(null)
        setPhoneGateAction({ kind: 'book_shift', shiftId: item.shift.id })
      } else if (isUnverifiedWorkplaceAckRequired(error)) {
        setBookingError(null)
        setBookingItem(null)
        setUnverifiedBookingError(null)
        setUnverifiedBookingItem(item)
      } else {
        setBookingError(getBookingErrorMessage(error))
      }
    } finally {
      setBookingSubmitting(false)
    }
  }

  async function handleConfirmUnverifiedBooking() {
    if (!unverifiedBookingItem) return

    const item = unverifiedBookingItem
    setUnverifiedBookingSubmitting(true)
    setUnverifiedBookingError(null)

    try {
      await acknowledgeUnverifiedWorkplace(item.business.id)
      await bookShift(item.shift.id)
      await Promise.all([refreshFeed(), refreshMyBookings()])
      maybeShowPushPrompt()
      setUnverifiedBookingItem(null)
    } catch (error) {
      if (isPhoneVerificationRequiredError(error)) {
        setUnverifiedBookingItem(null)
        setPhoneGateAction({ kind: 'book_shift', shiftId: item.shift.id })
      } else {
        setUnverifiedBookingError(getBookingErrorMessage(error))
      }
    } finally {
      setUnverifiedBookingSubmitting(false)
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
    if (!businessCompletionItem || !businessRosterShiftId || !currentBusinessId) return

    setBusinessCompletionSubmitting(true)
    setBusinessCompletionError(null)

    try {
      await completeBusinessBooking(businessCompletionItem.booking.id)
      await Promise.all([
        refreshBusinessShifts(currentBusinessId),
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
    if (!businessNoShowItem || !businessRosterShiftId || !currentBusinessId) return

    setBusinessNoShowSubmitting(true)
    setBusinessNoShowError(null)

    try {
      await markBusinessNoShow(businessNoShowItem.booking.id)
      await Promise.all([
        refreshBusinessShifts(currentBusinessId),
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
    if (!businessCancellationShift || !currentBusinessId) return

    setBusinessCancellationSubmitting(true)
    setBusinessCancellationError(null)

    try {
      await cancelBusinessShift(businessCancellationShift.shift.id)
      await Promise.all([
        refreshBusinessShifts(currentBusinessId),
        refreshFeed(),
        refreshMyBookings(),
      ])
      setBusinessCancellationShift(null)
      navigateAfterOverlay('replace', buildBusinessDashboardUrl(currentBusinessId, businessRouteTab))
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

  function handleReportListing(item: ShiftFeedItem) {
    if (!session) {
      openGenericAuth()
      return
    }
    if (!session.user.phone_confirmed_at) {
      void requestPhoneGatedAction({ kind: 'verify_phone' })
      return
    }
    setListingReportError(null)
    setListingReportItem(item)
  }

  async function handleSubmitListingReport(input: { category: string; details?: string }) {
    if (!listingReportItem) return
    setListingReportSubmitting(true)
    setListingReportError(null)
    try {
      await reportListing({
        shiftId: listingReportItem.shift.id,
        category: input.category,
        details: input.details,
      })
      setListingReportItem(null)
    } catch (error) {
      setListingReportError(getTrustErrorMessage(error))
    } finally {
      setListingReportSubmitting(false)
    }
  }

  async function handleSaveBusinessShift(
    values: BusinessShiftFormValues,
    publish: boolean,
    imageChange: ShiftImageChange,
  ) {
    if (!currentBusinessId) return

    setBusinessShiftEditorSubmitting(true)
    setBusinessShiftEditorError(null)
    setBusinessShiftPublishIssue(null)
    const input = toShiftMutationInput(values)
    let createdDraftId: string | null = null

    try {
      const needsDraftForImage = !businessEditShiftId && Boolean(imageChange.file)
      let shiftId: string

      if (needsDraftForImage && imageChange.file) {
        shiftId = await saveBusinessShift({
          businessId: currentBusinessId,
          input,
          publish: false,
        })
        createdDraftId = shiftId

        await uploadShiftImage(shiftId, imageChange.file)

        if (publish) {
          await saveBusinessShift({
            businessId: currentBusinessId,
            shiftId,
            input,
            publish: true,
          })
        }
      } else {
        shiftId = await saveBusinessShift({
          businessId: currentBusinessId,
          shiftId: businessEditShiftId ?? undefined,
          input,
          publish,
        })

        if (imageChange.file) {
          await uploadShiftImage(shiftId, imageChange.file)
        } else if (imageChange.remove) {
          await clearShiftImage(shiftId)
        }
      }

      const [shifts, , memberships] = await Promise.all([
        refreshBusinessShifts(currentBusinessId),
        refreshFeed(),
        refreshBusinessMemberships(),
      ])
      const savedShift = shifts.find((item) => item.shift.id === shiftId)
      const savedMembership = memberships.find((item) => item.business.id === currentBusinessId)
      if (
        publish
        && savedMembership?.business.marketplaceStatus === 'pending_review'
        && savedShift
        && savedShift.shift.status !== 'open'
        && savedShift.shift.status !== 'filled'
      ) {
        setBusinessShiftPublishIssue('pending_review')
        replace(buildBusinessShiftEditUrl(currentBusinessId, shiftId, businessRouteTab))
        return
      }
      const existingEditedShift = businessEditShiftId
        ? businessShifts.find((item) => item.shift.id === businessEditShiftId)?.shift
        : undefined
      const wasAlreadyPublished = existingEditedShift
        ? existingEditedShift.status !== 'draft'
        : false
      if (publish && !wasAlreadyPublished) {
        trackAnalyticsEventBestEffort(getBusinessShiftPublishedAnalyticsEvent(shiftId))
      }
      if (publish) maybeShowPushPrompt()
      replace(buildBusinessShiftUrl(currentBusinessId, shiftId, businessRouteTab))
    } catch (error) {
      if (createdDraftId) {
        await refreshBusinessShifts(currentBusinessId)
        replace(buildBusinessShiftEditUrl(currentBusinessId, createdDraftId, businessRouteTab))
      }
      const publishIssue = getBusinessShiftPublishIssue(error)
      setBusinessShiftPublishIssue(publishIssue)
      setBusinessShiftEditorError(publishIssue ? null : getBusinessErrorMessage(error))
    } finally {
      setBusinessShiftEditorSubmitting(false)
    }
  }

  async function handleSaveBusinessWorkplaceProfile(values: WorkplaceProfileValues) {
    if (!currentBusinessId) return

    setBusinessWorkplaceProfileSaving(true)
    setBusinessWorkplaceProfileError(null)
    try {
      await saveBusinessWorkplaceProfile(currentBusinessId, values)
      await Promise.all([
        refreshBusinessMemberships(),
        refreshBusinessWorkplaceProfile(currentBusinessId),
        refreshFeed(),
      ])
      if (selectedBusinessMembership?.memberRole === 'owner') {
        await refreshBusinessVerification(currentBusinessId)
      }
      backOr(buildBusinessDashboardUrl(currentBusinessId, businessRouteTab))
    } catch (error) {
      setBusinessWorkplaceProfileError(getWorkplaceProfileErrorMessage(error))
    } finally {
      setBusinessWorkplaceProfileSaving(false)
    }
  }

  async function handleUploadBusinessWorkplaceMedia(kind: WorkplaceMedia['kind'], file: File) {
    if (!currentBusinessId) return

    setBusinessWorkplaceMediaBusy(true)
    setBusinessWorkplaceProfileError(null)
    try {
      await uploadWorkplaceMedia(currentBusinessId, kind, file)
      await Promise.all([
        refreshBusinessWorkplaceProfile(currentBusinessId),
        refreshBusinessMemberships(),
        refreshFeed(),
      ])
    } catch (error) {
      await refreshBusinessWorkplaceProfile(currentBusinessId)
      setBusinessWorkplaceProfileError(getWorkplaceProfileErrorMessage(error))
    } finally {
      setBusinessWorkplaceMediaBusy(false)
    }
  }

  async function handleRemoveBusinessWorkplaceMedia(media: WorkplaceMedia) {
    if (!currentBusinessId) return

    setBusinessWorkplaceMediaBusy(true)
    setBusinessWorkplaceProfileError(null)
    try {
      await removeWorkplaceMedia(media.id)
      await Promise.all([
        refreshBusinessWorkplaceProfile(currentBusinessId),
        refreshBusinessMemberships(),
        refreshFeed(),
      ])
    } catch (error) {
      await refreshBusinessWorkplaceProfile(currentBusinessId)
      setBusinessWorkplaceProfileError(getWorkplaceProfileErrorMessage(error))
    } finally {
      setBusinessWorkplaceMediaBusy(false)
    }
  }

  async function handlePublishBusinessShift(shift: BusinessShiftSummary) {
    if (!currentBusinessId) return

    setBusinessShiftPublishing(true)
    setBusinessShiftPublishError(null)
    setBusinessShiftPublishIssue(null)

    try {
      await saveBusinessShift({
        businessId: currentBusinessId,
        shiftId: shift.shift.id,
        input: {
          jobType: shift.shift.jobType,
          title: shift.shift.title,
          description: shift.shift.description,
          startsAt: shift.shift.startsAt,
          endsAt: shift.shift.endsAt,
          slotsTotal: shift.shift.slotsTotal,
          payAmountVnd: shift.shift.payAmountVnd,
          address: shift.shift.address,
          latitude: shift.shift.latitude ?? null,
          longitude: shift.shift.longitude ?? null,
          locationNote: shift.shift.locationNote ?? '',
          requirements: shift.shift.requirements,
          benefits: shift.shift.benefits,
        },
        publish: true,
      })

      const [shifts, , memberships] = await Promise.all([
        refreshBusinessShifts(currentBusinessId),
        refreshFeed(),
        refreshBusinessMemberships(),
      ])
      const savedShift = shifts.find((item) => item.shift.id === shift.shift.id)
      const savedMembership = memberships.find((item) => item.business.id === currentBusinessId)
      const heldDraft = shift.shift.status === 'draft'
        && savedMembership?.business.marketplaceStatus === 'pending_review'
        && savedShift != null
        && savedShift.shift.status !== 'open'
        && savedShift.shift.status !== 'filled'
      if (heldDraft) {
        setBusinessShiftPublishIssue('pending_review')
        setBusinessShiftPublishError(null)
        return
      }

      // Publishing an existing draft is a separate path from the shift editor.
      // Record its first successful publication for the Business funnel.
      if (shift.shift.status === 'draft') {
        trackAnalyticsEventBestEffort(getBusinessShiftPublishedAnalyticsEvent(shift.shift.id))
      }

      maybeShowPushPrompt()
    } catch (error) {
      setBusinessShiftPublishError(getBusinessErrorMessage(error))
    } finally {
      setBusinessShiftPublishing(false)
    }
  }

  async function handleUploadBusinessVerificationEvidence(
    kind: VerificationEvidenceKind,
    file: File,
  ) {
    if (!currentBusinessId) return

    setBusinessVerificationUploading(true)
    setBusinessVerificationError(null)
    try {
      await uploadBusinessVerificationEvidence({
        businessId: currentBusinessId,
        kind,
        file,
      })
      await refreshBusinessVerification(currentBusinessId)
    } catch (error) {
      if (isPhoneVerificationRequiredError(error)) {
        setPhoneGateAction({ kind: 'open_business_verification', businessId: currentBusinessId })
      } else {
        setBusinessVerificationError(getBusinessVerificationErrorMessage(error))
      }
    } finally {
      setBusinessVerificationUploading(false)
    }
  }

  async function handleRemoveBusinessVerificationEvidence(evidence: BusinessVerificationEvidence) {
    if (!currentBusinessId) return

    setBusinessVerificationRemovingId(evidence.id)
    setBusinessVerificationError(null)
    try {
      await removeUnsubmittedBusinessVerificationEvidence(evidence)
      await refreshBusinessVerification(currentBusinessId)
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
    if (!currentBusinessId) return

    setBusinessVerificationSubmitting(true)
    setBusinessVerificationError(null)
    try {
      await submitBusinessVerification(currentBusinessId, values)
      await refreshBusinessVerification(currentBusinessId)
      replace(buildBusinessDashboardUrl(currentBusinessId, businessRouteTab))
    } catch (error) {
      if (isPhoneVerificationRequiredError(error)) {
        setPhoneGateAction({ kind: 'open_business_verification', businessId: currentBusinessId })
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
    const continueToShift = businessCreateContinuationRef.current === 'create_shift'

    try {
      const businessId = await createBusiness(values)
      trackAnalyticsEventBestEffort(getBusinessCreatedAnalyticsEvent())
      await Promise.all([
        refreshBusinessMemberships(),
        refreshFeed(),
      ])
      setSelectedBusinessId(businessId)
      setBusinessShifts([])
      setBusinessShiftsBusinessId(null)
      setBusinessCreateOpen(false)
      businessCreateContinuationRef.current = 'dashboard'

      if (continueToShift) {
        // Completing Business creation replaces the temporary overlay history
        // entry directly. Deferring via navigateAfterOverlay races with the
        // business-entry redirect and can land on the dashboard instead.
        replace(buildBusinessShiftNewUrl(businessId, businessRouteTab))
      } else {
        navigateAfterOverlay('replace', buildBusinessDashboardUrl(businessId))
      }
    } catch (error) {
      setBusinessCreateError(getBusinessOnboardingErrorMessage(error))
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
      setBusinessShiftsBusinessId(null)
      navigateAfterOverlay('replace', buildBusinessDashboardUrl(businessId))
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
    if (!currentBusinessId) return

    setBusinessInviteSubmitting(true)
    setBusinessInviteError(null)
    try {
      await inviteBusinessManager(currentBusinessId, email)
      await refreshBusinessTeamData(currentBusinessId)
      setBusinessInviteOpen(false)
    } catch (error) {
      setBusinessInviteError(getBusinessOnboardingErrorMessage(error))
    } finally {
      setBusinessInviteSubmitting(false)
    }
  }

  async function handleConfirmBusinessTeamAction() {
    if (!currentBusinessId || !businessTeamAction) return

    setBusinessTeamActionSubmitting(true)
    setBusinessTeamActionError(null)
    try {
      if (businessTeamAction.kind === 'revoke_invite') {
        await revokeBusinessInvite(businessTeamAction.inviteId)
      } else {
        await removeBusinessManager(currentBusinessId, businessTeamAction.managerUserId)
      }
      await refreshBusinessTeamData(currentBusinessId)
      setBusinessTeamAction(null)
    } catch (error) {
      setBusinessTeamActionError(getBusinessOnboardingErrorMessage(error))
    } finally {
      setBusinessTeamActionSubmitting(false)
    }
  }

  function handleNotificationToggle() {
    if (notificationOpen) {
      setNotificationOpen(false)
      return
    }

    setPushPlatformState(getPushPlatformState())
    setPushErrorMessage(null)
    setNotificationOpen(true)
    void Promise.all([
      refreshNotificationFirstPage(),
      refreshNotificationUnreadCount(),
    ])
  }

  async function handleEnablePush() {
    const publicKey = import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY?.trim()
    if (!publicKey) {
      setPushErrorMessage('Thông báo trình duyệt chưa sẵn sàng lúc này.')
      return
    }

    setPushBusy(true)
    setPushErrorMessage(null)
    try {
      const result = await enablePushForCurrentBrowser(publicKey)
      const state = getPushPlatformState()
      setPushPlatformState(state)

      if (result.ok) {
        setPushPromptOpen(false)
        return
      }

      if (result.code === 'IOS_INSTALL_REQUIRED') {
        setPushPromptOpen(false)
        setNotificationOpen(true)
        return
      }

      if (result.code === 'PERMISSION_DENIED') {
        setPushPromptOpen(false)
        setPushErrorMessage('Trình duyệt đang tắt quyền thông báo cho ShiftHuế.')
        return
      }

      setPushErrorMessage('Trình duyệt này chưa hỗ trợ thông báo đẩy.')
    } catch {
      setPushErrorMessage('Chưa bật được thông báo. Vui lòng thử lại.')
    } finally {
      setPushBusy(false)
    }
  }

  function handlePushLater() {
    if (session?.user.id) snoozePushPrompt(session.user.id)
    setPushPromptOpen(false)
    setPushErrorMessage(null)
  }

  async function handleLoadMoreNotifications() {
    if (notificationLoadingMore || !notificationHasMore || notifications.length === 0) return

    const requestUserId = notificationUserIdRef.current
    if (!requestUserId) return

    const lastItem = notifications[notifications.length - 1]
    setNotificationLoadingMore(true)
    setNotificationError(null)
    try {
      const nextItems = await fetchMyNotifications(50, lastItem.createdAt)
      if (notificationUserIdRef.current !== requestUserId) return
      setNotifications((current) => {
        const existingIds = new Set(current.map((item) => item.id))
        const unseenItems = nextItems.filter((item) => !existingIds.has(item.id))
        return [...current, ...unseenItems]
      })
      setNotificationHasMore(nextItems.length === NOTIFICATION_PAGE_SIZE)
    } catch {
      if (notificationUserIdRef.current === requestUserId) {
        setNotificationError('Chưa tải thêm được thông báo. Vui lòng thử lại.')
      }
    } finally {
      if (notificationUserIdRef.current === requestUserId) setNotificationLoadingMore(false)
    }
  }

  async function handleOpenNotification(item: AppNotification) {
    setNotificationError(null)
    try {
      if (!item.readAt) {
        await markNotificationRead(item.id)
        const readAt = new Date().toISOString()
        setNotifications((current) => current.map((candidate) => (
          candidate.id === item.id ? { ...candidate, readAt } : candidate
        )))
        setNotificationUnreadCount((count) => Math.max(count - 1, 0))
      }
    } catch {
      setNotificationError('Chưa cập nhật được trạng thái thông báo.')
    }

    setNotificationOpen(false)
    navigate(item.actionUrl)
  }

  async function handleMarkAllNotificationsRead() {
    if (notificationUnreadCount === 0) return

    setNotificationError(null)
    try {
      await markAllNotificationsRead()
      const readAt = new Date().toISOString()
      setNotifications((current) => current.map((item) => (
        item.readAt ? item : { ...item, readAt }
      )))
      setNotificationUnreadCount(0)
    } catch {
      setNotificationError('Chưa đánh dấu hết thông báo đã đọc. Vui lòng thử lại.')
    }
  }

  async function handleSaveWorkerProfile(values: WorkerProfileValues) {
    setWorkerProfileSaving(true)
    setWorkerProfileError(null)
    try {
      await saveMyWorkerProfile(values)
      await refreshWorkerProfile()
    } catch (error) {
      setWorkerProfileError(getWorkerProfileErrorMessage(error))
    } finally {
      setWorkerProfileSaving(false)
    }
  }

  async function handleUploadWorkerAvatar(file: File) {
    setWorkerProfileAvatarBusy(true)
    setWorkerProfileError(null)
    try {
      await uploadWorkerAvatar(file)
      await refreshWorkerProfile()
    } catch (error) {
      setWorkerProfileError(getWorkerProfileErrorMessage(error))
    } finally {
      setWorkerProfileAvatarBusy(false)
    }
  }

  async function handleClearWorkerAvatar() {
    setWorkerProfileAvatarBusy(true)
    setWorkerProfileError(null)
    try {
      await clearWorkerAvatar()
      await refreshWorkerProfile()
    } catch (error) {
      setWorkerProfileError(getWorkerProfileErrorMessage(error))
    } finally {
      setWorkerProfileAvatarBusy(false)
    }
  }

  async function handleSignOut() {
    try {
      await disablePushForCurrentBrowser().catch(() => false)
      await getSupabaseClient().auth.signOut()
    } finally {
      setSession(null)
      setAccountSummary(null)
      setAccountSummaryLoading(false)
      setAccountSummaryError(null)
      setWorkerProfile(null)
      setWorkerProfileAvatarUrl(null)
      setWorkerProfileLoading(false)
      setWorkerProfileSaving(false)
      setWorkerProfileAvatarBusy(false)
      setWorkerProfileError(null)
      setPhoneGateAction(null)
      setPendingBooking(null)
      setMyBookings([])
      setAttendanceItem(null)
      setBusinessMemberships([])
      setSelectedBusinessId(null)
      setBusinessShifts([])
      setBusinessShiftsBusinessId(null)
      setBusinessRoster([])
      setBusinessCompletionItem(null)
      setBusinessNoShowItem(null)
      setWorkerCancellationItem(null)
      setBusinessCancellationShift(null)
      setBusinessShiftEditorError(null)
      setBusinessShiftPublishIssue(null)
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
      setNotifications([])
      setNotificationUnreadCount(0)
      setNotificationOpen(false)
      setNotificationLoading(false)
      setNotificationLoadingMore(false)
      setNotificationHasMore(false)
      setNotificationError(null)
      setPushPlatformState(getPushPlatformState())
      setPushBusy(false)
      setPushErrorMessage(null)
      setPushPromptOpen(false)
      replace('/')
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
                className={activeTopbarSection === 'my_shifts' ? 'topbar-link topbar-link--active' : 'topbar-link'}
                type="button"
                onClick={() => navigate(buildMyShiftsUrl())}
              >
                Ca của tôi
              </button>
              <button
                className={activeTopbarSection === 'business' ? 'topbar-link topbar-link--active' : 'topbar-link'}
                type="button"
                onClick={() => navigate('/business')}
              >
                Nơi làm việc
              </button>
              {isAdmin ? (
                <button
                  className={activeTopbarSection === 'admin' ? 'topbar-link topbar-link--active' : 'topbar-link'}
                  type="button"
                  onClick={() => navigate(buildAdminQueueUrl())}
                >
                  Quản trị
                </button>
              ) : null}
              <div className="notification-shell">
                <NotificationBell
                  unreadCount={notificationUnreadCount}
                  open={notificationOpen}
                  onToggle={handleNotificationToggle}
                />
                <NotificationCenter
                  open={notificationOpen}
                  items={notifications}
                  unreadCount={notificationUnreadCount}
                  loading={notificationLoading}
                  loadingMore={notificationLoadingMore}
                  hasMore={notificationHasMore}
                  errorMessage={notificationError}
                  pushState={pushPlatformState}
                  pushBusy={pushBusy}
                  pushErrorMessage={pushErrorMessage}
                  onClose={() => setNotificationOpen(false)}
                  onMarkAllRead={() => void handleMarkAllNotificationsRead()}
                  onOpenItem={(item) => void handleOpenNotification(item)}
                  onLoadMore={() => void handleLoadMoreNotifications()}
                  onRetry={() => void Promise.all([
                    refreshNotificationFirstPage(),
                    refreshNotificationUnreadCount(),
                  ])}
                  onEnablePush={() => void handleEnablePush()}
                />
              </div>
              <button
                className={activeTopbarSection === 'account' ? 'account-button account-button--active' : 'account-button'}
                type="button"
                onClick={() => navigate(buildAccountUrl())}
                aria-label="Tài khoản"
                title="Tài khoản"
              >
                <span>{session.user.email?.charAt(0).toUpperCase() ?? 'S'}</span>
              </button>
            </>
          ) : (
            <>
              <button
                className="topbar-link"
                type="button"
                onClick={route.kind === 'feed' ? handlePublicBusinessIntent : handleBusinessIntent}
                disabled={!authReady}
              >
                Đăng ca
              </button>
              <button className="topbar-link" type="button" onClick={openGenericAuth} disabled={!authReady}>
                Đăng nhập
              </button>
            </>
          )}
        </div>
      </header>

      <PushPrompt
        open={Boolean(session) && pushPromptOpen}
        busy={pushBusy}
        errorMessage={pushErrorMessage}
        onEnable={() => void handleEnablePush()}
        onLater={handlePushLater}
      />

      {route.kind === 'feed' ? (
        !authReady ? (
          <main className="page-container empty-state">
            <h1>Đang mở ShiftHuế…</h1>
          </main>
        ) : session ? (
          <ShiftFeed
            items={feedItems}
            loading={feedLoading}
            errorMessage={feedError}
            filter={route.job}
            onFilterChange={(job) => replace(buildFeedUrl(job))}
            onOpenShift={(item) => navigate(buildFeedShiftUrl(item.shift.id, route.job))}
            onOpenWorkplace={(item) => navigate(buildWorkplaceUrl(item.business.id))}
            onRetry={() => void refreshFeed()}
            hasMore={feedHasMore}
            loadingMore={feedLoadingMore}
            onLoadMore={() => void loadMoreFeed()}
          />
        ) : (
          <PublicHome
            businessFirst={isBusinessValidationVisit(window.location.href) || isFacebookOrganicBusinessVisit(window.location.href)}
            businessOnly={isBusinessValidationRound2Visit(window.location.href) || isFacebookOrganicBusinessVisit(window.location.href)}
            items={feedItems}
            loading={feedLoading}
            errorMessage={feedError}
            filter={route.job}
            onFilterChange={(job) => replace(buildFeedUrl(job))}
            onOpenShift={(item) => navigate(buildFeedShiftUrl(item.shift.id, route.job))}
            onOpenWorkplace={(item) => navigate(buildWorkplaceUrl(item.business.id))}
            onRetry={() => void refreshFeed()}
            hasMore={feedHasMore}
            loadingMore={feedLoadingMore}
            onLoadMore={() => void loadMoreFeed()}
            onWorkerCta={handlePublicWorkerCta}
            onBusinessIntent={handlePublicBusinessIntent}
            onOpenSupport={() => navigate(buildSupportUrl())}
          />
        )
      ) : route.kind === 'my_shifts' ? (
        <MyShiftsPage
          session={session}
          loading={myBookingsLoading}
          errorMessage={myBookingsError}
          items={myBookings}
          activeTab={route.tab}
          onTabChange={(tab) => replace(buildMyShiftsUrl(tab))}
          onLogin={openGenericAuth}
          onOpenShift={(item) => navigate(buildMyShiftUrl(item.shift.id, route.tab))}
          onBrowse={() => navigate(buildFeedUrl())}
          onRetry={() => void refreshMyBookings()}
          onAttendanceAction={handleAttendanceRequest}
          onCancel={handleWorkerCancellationRequest}
          onReview={handleWorkerReviewRequest}
          onReport={handleWorkerReportRequest}
        />
      ) : route.kind === 'account_worker_profile' ? (
        !authReady ? (
          <main className="page-container empty-state">
            <h1>Đang mở ShiftHuế…</h1>
          </main>
        ) : !session ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Hồ sơ người làm</p>
            <h1>Đăng nhập để xem hồ sơ</h1>
            <button className="primary-button" type="button" onClick={openGenericAuth}>Đăng nhập</button>
          </main>
        ) : workerProfileLoading && !workerProfile ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Hồ sơ người làm</p>
            <h1>Đang tải hồ sơ…</h1>
          </main>
        ) : workerProfile ? (
          <WorkerProfileEditor
            profile={workerProfile}
            avatarUrl={workerProfileAvatarUrl}
            isSaving={workerProfileSaving}
            avatarBusy={workerProfileAvatarBusy}
            errorMessage={workerProfileError}
            onBack={() => backOr(buildAccountUrl())}
            onSave={(values) => void handleSaveWorkerProfile(values)}
            onAvatarChange={(file) => void handleUploadWorkerAvatar(file)}
            onAvatarRemove={() => void handleClearWorkerAvatar()}
          />
        ) : (
          <main className="page-container empty-state">
            <p className="eyebrow">Hồ sơ người làm</p>
            <h1>Chưa tải được hồ sơ</h1>
            <p>{workerProfileError ?? 'Vui lòng thử lại sau một chút.'}</p>
            <button className="primary-button" type="button" onClick={() => void refreshWorkerProfile()}>
              Thử lại
            </button>
          </main>
        )
      ) : route.kind === 'account' ? (
        !authReady ? (
          <main className="page-container empty-state">
            <h1>Đang mở ShiftHuế…</h1>
          </main>
        ) : !session ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Tài khoản</p>
            <h1>Đăng nhập để xem tài khoản</h1>
            <button className="primary-button" type="button" onClick={openGenericAuth}>Đăng nhập</button>
          </main>
        ) : (
          <AccountHub
            email={session.user.email}
            displayName={typeof session.user.user_metadata?.display_name === 'string' ? session.user.user_metadata.display_name : undefined}
            summary={accountSummary}
            activitySummary={accountActivitySummary}
            activityLoading={myBookingsLoading || businessMembershipsLoading}
            phoneVerified={Boolean(session.user.phone_confirmed_at)}
            notificationStatus={accountNotificationStatus}
            summaryLoading={accountSummaryLoading}
            summaryError={accountSummaryError}
            onRetrySummary={() => void refreshAccountSummary()}
            onOpenMyShifts={() => navigate(buildMyShiftsUrl())}
            onOpenWorkerProfile={() => navigate(buildAccountWorkerProfileUrl())}
            onOpenBusiness={() => navigate('/business')}
            onOpenSupport={() => navigate(buildSupportUrl())}
            onVerifyPhone={() => void requestPhoneGatedAction({ kind: 'verify_phone' })}
            onSignOut={() => void handleSignOut()}
          />
        )
      ) : route.kind === 'support' ? (
        <SupportPage
          signedIn={Boolean(session)}
          onBack={() => backOr(session ? buildAccountUrl() : buildFeedUrl())}
          onLogin={openGenericAuth}
        />
      ) : route.kind === 'workplace_profile' ? (
        publicWorkplaceLoading ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Nơi làm việc</p>
            <h1>Đang tải thông tin…</h1>
          </main>
        ) : publicWorkplaceError ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Nơi làm việc</p>
            <h1>Chưa tải được nơi làm việc</h1>
            <p>Thử lại sau một chút nhé.</p>
            <button className="primary-button" type="button" onClick={() => void refreshPublicWorkplace(route.businessId)}>
              Thử lại
            </button>
          </main>
        ) : publicWorkplace ? (
          <WorkplaceProfile
            profile={publicWorkplace}
            shifts={publicWorkplaceShifts}
            shiftsLoading={false}
            shiftsError={null}
            onBack={() => backOr(buildFeedUrl())}
            onOpenShift={(item) => navigate(buildFeedShiftUrl(item.shift.id))}
            onRetryShifts={() => void refreshPublicWorkplace(route.businessId)}
          />
        ) : (
          <main className="page-container empty-state">
            <p className="eyebrow">Không tìm thấy nơi làm việc</p>
            <h1>Nơi làm việc này không còn hiển thị</h1>
            <button className="primary-button" type="button" onClick={() => backOr(buildFeedUrl())}>
              Xem ca đang mở
            </button>
          </main>
        )
      ) : route.kind === 'admin_queue' || route.kind === 'admin_case' ? (
        !session ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Quản trị</p>
            <h1>Bạn cần đăng nhập</h1>
            <button className="primary-button" type="button" onClick={openGenericAuth}>Đăng nhập</button>
          </main>
        ) : (
          <AdminMfaGate>
            <AdminVerificationArea
              route={route}
              navigate={navigate}
              replace={replace}
              backOr={backOr}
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
      ) : route.kind === 'business_worker_profile' ? (
        !session ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Hồ sơ người làm</p>
            <h1>Đăng nhập để xem hồ sơ người làm</h1>
            <button className="primary-button" type="button" onClick={openBusinessAuth}>Đăng nhập</button>
          </main>
        ) : businessMembershipsLoading ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Hồ sơ người làm</p>
            <h1>Đang tải nơi làm việc…</h1>
          </main>
        ) : !selectedBusinessMembership || !selectedBusinessCapabilities?.canOperate ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Hồ sơ người làm</p>
            <h1>Bạn không có quyền xem hồ sơ này.</h1>
            <button className="primary-button" type="button" onClick={() => replace('/business')}>Về nơi làm việc</button>
          </main>
        ) : businessWorkerProfileLoading && !businessWorkerProfile ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Hồ sơ người làm</p>
            <h1>Đang tải hồ sơ…</h1>
          </main>
        ) : businessWorkerProfile ? (
          <BusinessWorkerProfile
            profile={businessWorkerProfile}
            avatarUrl={businessWorkerProfileAvatarUrl}
            onBack={() => backOr(buildBusinessDashboardUrl(route.businessId, route.tab))}
          />
        ) : (
          <main className="page-container empty-state">
            <p className="eyebrow">Hồ sơ người làm</p>
            <h1>Chưa tải được hồ sơ</h1>
            <p>{businessWorkerProfileError ?? 'Vui lòng thử lại.'}</p>
            <button
              className="primary-button"
              type="button"
              onClick={() => void refreshBusinessWorkerProfile(route.businessId, route.workerId)}
            >
              Thử lại
            </button>
          </main>
        )
      ) : isBusinessWorkplaceProfileEditRoute ? (
        !session ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Thông tin nơi làm việc</p>
            <h1>Đăng nhập để chỉnh nơi làm việc</h1>
            <button className="primary-button" type="button" onClick={openBusinessAuth}>Đăng nhập</button>
          </main>
        ) : businessMembershipsLoading ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Thông tin nơi làm việc</p>
            <h1>Đang tải nơi làm việc…</h1>
          </main>
        ) : !selectedBusinessMembership || !selectedBusinessCapabilities?.canOperate ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Thông tin nơi làm việc</p>
            <h1>Bạn không có quyền chỉnh thông tin nơi làm việc này.</h1>
            <button className="primary-button" type="button" onClick={() => replace('/business')}>Về nơi làm việc</button>
          </main>
        ) : businessWorkplaceProfileLoading && !businessWorkplaceProfile ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Thông tin nơi làm việc</p>
            <h1>Đang tải thông tin…</h1>
          </main>
        ) : businessWorkplaceProfile ? (
          <WorkplaceEditor
            profile={businessWorkplaceProfile}
            isSaving={businessWorkplaceProfileSaving}
            mediaBusy={businessWorkplaceMediaBusy}
            errorMessage={businessWorkplaceProfileError}
            onBack={() => backOr(buildBusinessDashboardUrl(selectedBusinessMembership.business.id, businessRouteTab))}
            onSave={(values) => void handleSaveBusinessWorkplaceProfile(values)}
            onUploadMedia={(kind, file) => void handleUploadBusinessWorkplaceMedia(kind, file)}
            onRemoveMedia={(media) => void handleRemoveBusinessWorkplaceMedia(media)}
          />
        ) : (
          <main className="page-container empty-state">
            <p className="eyebrow">Thông tin nơi làm việc</p>
            <h1>Chưa tải được thông tin nơi làm việc</h1>
            <p>{businessWorkplaceProfileError ?? 'Vui lòng thử lại.'}</p>
            <button
              className="primary-button"
              type="button"
              onClick={() => {
                if (currentBusinessId) void refreshBusinessWorkplaceProfile(currentBusinessId)
              }}
            >
              Thử lại
            </button>
          </main>
        )
      ) : isBusinessDashboardRoute ? (
        !session ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Nơi làm việc</p>
            <h1>Đăng nhập để quản lý nơi làm việc</h1>
            <p>Tạo ca, quản lý người làm và theo dõi các ca đã đăng.</p>
            <button className="primary-button" type="button" onClick={openBusinessAuth}>Đăng nhập</button>
          </main>
        ) : businessMembershipsLoading
          || businessMembershipsResolvedUserId !== session.user.id
          || incomingBusinessInvitesLoading ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Nơi làm việc</p>
            <h1>Đang tải nơi làm việc…</h1>
          </main>
        ) : routeBusinessId && !selectedBusinessMembership ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Nơi làm việc</p>
            <h1>Bạn không có quyền truy cập nơi làm việc này.</h1>
            <button className="primary-button" type="button" onClick={() => replace('/business')}>
              Về nơi làm việc
            </button>
          </main>
        ) : operatorMemberships.length === 0 ? (
          <BusinessOnboarding
            incomingInvites={incomingBusinessInvites}
            acceptingInviteId={acceptingBusinessInviteId}
            inviteErrorMessage={incomingBusinessInvitesError}
            onCreateBusiness={() => openBusinessCreate('generic')}
            onAcceptInvite={(invite) => void handleAcceptBusinessInvite(invite)}
          />
        ) : (
          <BusinessDashboard
            memberships={operatorMemberships}
            selectedBusinessId={currentBusinessId}
            activeShiftTab={businessRouteTab}
            shifts={currentBusinessShifts}
            loading={businessShiftsLoading}
            errorMessage={businessShiftsError}
            incomingInvites={incomingBusinessInvites}
            acceptingInviteId={acceptingBusinessInviteId}
            incomingInviteErrorMessage={incomingBusinessInvitesError}
            onAcceptInvite={(invite) => void handleAcceptBusinessInvite(invite)}
            verificationPanel={selectedBusinessMembership?.memberRole === 'owner' ? (
              businessVerificationLoading ? (
                <section className="business-verification-panel">
                  <div className="data-state"><strong>Đang tải thông tin xác minh…</strong></div>
                </section>
              ) : businessVerificationError ? (
                <section className="business-verification-panel">
                  <div className="data-state data-state--error">
                    <strong>Chưa tải được thông tin xác minh</strong>
                    <span>{businessVerificationError}</span>
                    <button
                      className="secondary-button"
                      type="button"
                      onClick={() => {
                        if (currentBusinessId) void refreshBusinessVerification(currentBusinessId)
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
                  phoneVerified={Boolean(session.user.phone_confirmed_at)}
                  decisionNote={businessVerificationContext?.decisionNote}
                  onVerifyPhone={() => void requestPhoneGatedAction({ kind: 'verify_phone' })}
                  onOpenVerification={() => {
                    if (currentBusinessId) {
                      void requestPhoneGatedAction({
                        kind: 'open_business_verification',
                        businessId: currentBusinessId,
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
                  if (currentBusinessId) void refreshBusinessTeamData(currentBusinessId)
                }}
              />
            ) : undefined}
            onSelectBusiness={(businessId) => {
              setSelectedBusinessId(businessId)
              setBusinessShifts([])
              setBusinessShiftsBusinessId(null)
              setBusinessTeam([])
              setBusinessPendingInvites([])
              setBusinessVerificationContext(null)
              setBusinessVerificationError(null)
              replace(buildBusinessDashboardUrl(businessId, businessRouteTab))
            }}
            onShiftTabChange={(tab) => {
              if (currentBusinessId) replace(buildBusinessDashboardUrl(currentBusinessId, tab))
            }}
            onOpenShift={(shiftId) => {
              setBusinessShiftPublishError(null)
              if (currentBusinessId) navigate(buildBusinessShiftUrl(currentBusinessId, shiftId, businessRouteTab))
            }}
            onCreateShift={() => {
              if (!currentBusinessId) return
              openBusinessShiftNew(currentBusinessId)
            }}
            onEditWorkplace={() => {
              if (currentBusinessId) navigate(buildBusinessWorkplaceProfileEditUrl(currentBusinessId, businessRouteTab))
            }}
            onRetry={() => {
              if (currentBusinessId) void refreshBusinessShifts(currentBusinessId)
            }}
          />
        )
      ) : isBusinessVerificationRoute ? (
        !session ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Xác minh nơi làm việc</p>
            <h1>Đăng nhập để tiếp tục.</h1>
            <button className="primary-button" type="button" onClick={openBusinessAuth}>Đăng nhập</button>
          </main>
        ) : businessMembershipsLoading ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Xác minh nơi làm việc</p>
            <h1>Đang tải nơi làm việc…</h1>
          </main>
        ) : selectedBusinessMembership?.memberRole !== 'owner' ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Xác minh nơi làm việc</p>
            <h1>Chỉ chủ nơi làm việc mới có thể quản lý phần này.</h1>
            <button className="primary-button" type="button" onClick={() => replace('/business')}>Quay lại nơi làm việc</button>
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
            onBack={() => {
              if (currentBusinessId) backOr(buildBusinessDashboardUrl(currentBusinessId, businessRouteTab))
              else replace('/business')
            }}
            onEditWorkplace={() => {
              if (currentBusinessId) navigate(buildBusinessWorkplaceProfileEditUrl(currentBusinessId, businessRouteTab))
            }}
            onSubmit={(values) => void handleSubmitBusinessVerification(values)}
            onUpload={(kind, file) => void handleUploadBusinessVerificationEvidence(kind, file)}
            onRemoveEvidence={(evidence) => void handleRemoveBusinessVerificationEvidence(evidence)}
            onPreviewEvidence={(evidence) => void handlePreviewBusinessVerificationEvidence(evidence)}
          />
        ) : (
          <main className="page-container empty-state">
            <p className="eyebrow">Xác minh nơi làm việc</p>
            <h1>Chưa mở được phần xác minh</h1>
            <p>{businessVerificationError ?? 'Vui lòng thử lại.'}</p>
            <button
              className="primary-button"
              type="button"
              onClick={() => {
                if (currentBusinessId) {
                  void requestPhoneGatedAction({
                    kind: 'open_business_verification',
                    businessId: currentBusinessId,
                  })
                }
              }}
            >
              Thử lại
            </button>
          </main>
        )
      ) : isBusinessCreateRoute ? (
        !session ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Tạo ca mới</p>
            <h1>Đăng nhập để tạo ca.</h1>
            <button className="primary-button" type="button" onClick={openBusinessAuth}>Đăng nhập</button>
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
            publishIssue={businessShiftPublishIssue}
            onDismissPublishIssue={() => setBusinessShiftPublishIssue(null)}
            onOpenVerification={() => {
              if (!currentBusinessId) return
              setBusinessShiftPublishIssue(null)
              void requestPhoneGatedAction({ kind: 'open_business_verification', businessId: currentBusinessId })
            }}
            onVerifyPhone={() => {
              setBusinessShiftPublishIssue(null)
              void requestPhoneGatedAction({ kind: 'verify_phone' })
            }}
            onBack={() => {
              if (currentBusinessId) backOr(buildBusinessDashboardUrl(currentBusinessId, businessRouteTab))
              else replace('/business')
            }}
            onSave={(values, publish, imageChange) => void handleSaveBusinessShift(values, publish, imageChange)}
          />
        ) : (
          <main className="page-container empty-state">
            <p className="eyebrow">Tạo ca mới</p>
            <h1>Bạn chưa có quyền tạo ca.</h1>
            <button className="primary-button" type="button" onClick={() => replace('/business')}>Quay lại nơi làm việc</button>
          </main>
        )
      ) : businessEditShiftId ? (
        !session ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Chỉnh sửa ca</p>
            <h1>Đăng nhập để chỉnh sửa ca</h1>
            <button className="primary-button" type="button" onClick={openBusinessAuth}>Đăng nhập</button>
          </main>
        ) : selectedBusinessShift && selectedBusinessMembership && selectedBusinessCapabilities?.canOperate ? (
          <BusinessShiftEditor
            membership={selectedBusinessMembership}
            shift={selectedBusinessShift}
            isSubmitting={businessShiftEditorSubmitting}
            errorMessage={businessShiftEditorError}
            publishIssue={businessShiftPublishIssue}
            onDismissPublishIssue={() => setBusinessShiftPublishIssue(null)}
            onOpenVerification={() => {
              if (!currentBusinessId) return
              setBusinessShiftPublishIssue(null)
              void requestPhoneGatedAction({ kind: 'open_business_verification', businessId: currentBusinessId })
            }}
            onVerifyPhone={() => {
              setBusinessShiftPublishIssue(null)
              void requestPhoneGatedAction({ kind: 'verify_phone' })
            }}
            onBack={() => {
              if (currentBusinessId) {
                backOr(buildBusinessShiftUrl(currentBusinessId, businessEditShiftId, businessRouteTab))
              } else {
                replace('/business')
              }
            }}
            onSave={(values, publish, imageChange) => void handleSaveBusinessShift(values, publish, imageChange)}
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
            <button className="primary-button" type="button" onClick={() => replace('/business')}>Quay lại nơi làm việc</button>
          </main>
        )
      ) : businessRosterShiftId ? (
        !session ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Danh sách người làm</p>
            <h1>Đăng nhập để xem danh sách người làm</h1>
            <button className="primary-button" type="button" onClick={openBusinessAuth}>Đăng nhập</button>
          </main>
        ) : selectedBusinessShift && selectedBusinessCapabilities?.canOperate ? (
          <BusinessRoster
            shift={selectedBusinessShift}
            businessName={selectedBusinessMembership?.business.name ?? 'Nơi làm việc'}
            items={businessRoster}
            loading={businessRosterLoading}
            errorMessage={businessRosterError}
            onBack={() => {
              if (currentBusinessId) backOr(buildBusinessDashboardUrl(currentBusinessId, businessRouteTab))
              else replace('/business')
            }}
            onEdit={() => {
              if (!currentBusinessId) return
              setBusinessShiftEditorError(null)
              setBusinessShiftPublishIssue(null)
              setBusinessShiftPublishError(null)
              navigate(buildBusinessShiftEditUrl(currentBusinessId, businessRosterShiftId, businessRouteTab))
            }}
            canPublish={Boolean(selectedBusinessCapabilities?.canPublish)}
            publishing={businessShiftPublishing}
            publishError={businessShiftPublishError}
            publishIssue={businessShiftPublishIssue}
            onVerifyPhone={() => {
              setBusinessShiftPublishIssue(null)
              void requestPhoneGatedAction({ kind: 'verify_phone' })
            }}
            onPublish={() => void handlePublishBusinessShift(selectedBusinessShift)}
            onComplete={handleBusinessCompletionRequest}
            canMarkNoShow={Boolean(selectedBusinessCapabilities?.canOperate)}
            onMarkNoShow={handleBusinessNoShowRequest}
            canManageTrust={Boolean(selectedBusinessCapabilities?.canOperate)}
            onReview={handleBusinessReviewRequest}
            onReport={handleBusinessReportRequest}
            onOpenWorkerProfile={(item) => {
              if (currentBusinessId) {
                navigate(buildBusinessWorkerProfileUrl(currentBusinessId, item.worker.id, businessRouteTab))
              }
            }}
            onCancel={() => handleBusinessCancellationRequest(selectedBusinessShift)}
            onRetry={() => void refreshBusinessRoster(businessRosterShiftId)}
          />
        ) : businessMembershipsLoading || businessShiftsLoading ? (
          <main className="page-container empty-state">
            <p className="eyebrow">Danh sách người làm</p>
            <h1>Đang tải ca…</h1>
          </main>
        ) : (
          <main className="page-container empty-state">
            <p className="eyebrow">Danh sách người làm</p>
            <h1>Ca này không thuộc nơi làm việc của bạn.</h1>
            <button className="primary-button" type="button" onClick={() => replace('/business')}>Quay lại nơi làm việc</button>
          </main>
        )
      ) : route.kind === 'not_found' ? (
        <main className="page-container empty-state">
          <p className="eyebrow">Không tìm thấy trang</p>
          <h1>Trang này không tồn tại</h1>
          <button className="primary-button" type="button" onClick={() => replace('/')}>
            Về trang chính
          </button>
        </main>
      ) : selectedItem && route.kind === 'my_shift' ? (
        <ShiftDetail
          item={selectedItem}
          bookings={ownBookingRecords}
          workerId={session?.user.id ?? 'anonymous'}
          onBack={() => backOr(buildMyShiftsUrl(route.tab))}
          onBook={() => handleBookRequest(selectedItem)}
          onOpenWorkplace={() => navigate(buildWorkplaceUrl(selectedItem.business.id))}
          onAttendanceAction={handleAttendanceRequest}
          onReportListing={() => handleReportListing(selectedItem)}
        />
      ) : selectedItem && route.kind === 'feed_shift' ? (
        <ShiftDetail
          item={selectedItem}
          bookings={ownBookingRecords}
          workerId={session?.user.id ?? 'anonymous'}
          onBack={() => backOr(buildFeedUrl(route.job))}
          onBook={() => handleBookRequest(selectedItem)}
          onOpenWorkplace={() => navigate(buildWorkplaceUrl(selectedItem.business.id))}
          onReportListing={() => handleReportListing(selectedItem)}
        />
      ) : route.kind === 'my_shift' && !session ? (
        <main className="page-container empty-state">
          <p className="eyebrow">Ca của tôi</p>
          <h1>Đăng nhập để xem ca này</h1>
          <button className="primary-button" type="button" onClick={openGenericAuth}>Đăng nhập</button>
        </main>
      ) : route.kind === 'my_shift' && myBookingsLoading ? (
        <main className="page-container empty-state">
          <p className="eyebrow">Ca của tôi</p>
          <h1>Đang tải thông tin ca…</h1>
        </main>
      ) : route.kind === 'my_shift' ? (
        <main className="page-container empty-state">
          <p className="eyebrow">Ca của tôi</p>
          <h1>Không tìm thấy ca này</h1>
          <p>Ca này không còn trong danh sách ca bạn đã đặt.</p>
          <button className="primary-button" type="button" onClick={() => backOr(buildMyShiftsUrl(route.tab))}>
            Về Ca của tôi
          </button>
        </main>
      ) : route.kind === 'feed_shift' && feedLoading ? (
        <main className="page-container empty-state">
          <p className="eyebrow">Ca làm</p>
          <h1>Đang tải thông tin ca…</h1>
        </main>
      ) : route.kind === 'feed_shift' ? (
        <main className="page-container empty-state">
          <p className="eyebrow">Không tìm thấy ca</p>
          <h1>Không tìm thấy ca này</h1>
          <p>Ca có thể đã đủ người hoặc không còn mở. Quay lại để xem các ca khác.</p>
          <button className="primary-button" type="button" onClick={() => backOr(buildFeedUrl(route.job))}>
            Xem ca đang mở
          </button>
        </main>
      ) : (
        <main className="page-container empty-state">
          <p className="eyebrow">Không tìm thấy trang</p>
          <h1>Trang này chưa sẵn sàng</h1>
          <button className="primary-button" type="button" onClick={() => replace('/')}>Về trang chính</button>
        </main>
      )}

      {authOpen ? (
        <AuthModal context={authContext} onClose={() => closeOverlay('auth')} />
      ) : null}

      {businessCreateOpen ? (
        <BusinessCreateModal
          isSubmitting={businessCreateSubmitting}
          errorMessage={businessCreateError}
          onClose={() => {
            if (!businessCreateSubmitting) closeOverlay('business-create')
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
            if (!businessInviteSubmitting) closeOverlay('business-invite')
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
            if (!businessTeamActionSubmitting) closeOverlay('business-team-action')
          }}
          onConfirm={() => void handleConfirmBusinessTeamAction()}
        />
      ) : null}

      {bookingItem ? (
        <BookingModal
          shift={bookingItem.shift}
          business={bookingItem.business}
          onClose={() => {
            if (!bookingSubmitting) closeOverlay('booking')
          }}
          onConfirm={() => void handleConfirmBooking(bookingItem)}
          isSubmitting={bookingSubmitting}
          errorMessage={bookingError}
        />
      ) : null}

      {unverifiedBookingItem ? (
        <UnverifiedBookingModal
          shift={unverifiedBookingItem.shift}
          business={unverifiedBookingItem.business}
          isSubmitting={unverifiedBookingSubmitting}
          errorMessage={unverifiedBookingError}
          onReview={() => {
            if (!unverifiedBookingSubmitting) closeOverlay('unverified-booking')
          }}
          onConfirm={() => void handleConfirmUnverifiedBooking()}
        />
      ) : null}

      {attendanceItem && attendanceAction ? (
        <AttendanceActionModal
          item={attendanceItem}
          action={attendanceAction}
          isSubmitting={attendanceSubmitting}
          errorMessage={attendanceError}
          onClose={() => {
            if (!attendanceSubmitting) closeOverlay('attendance')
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
            if (!workerCancellationSubmitting) closeOverlay('worker-cancellation')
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
            if (!businessCancellationSubmitting) closeOverlay('business-cancellation')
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
            if (!businessNoShowSubmitting) closeOverlay('business-no-show')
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
            if (!businessCompletionSubmitting) closeOverlay('business-completion')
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
            if (!trustReviewSubmitting) closeOverlay('review')
          }}
          onSubmit={(input) => void handleSaveTrustReview(input)}
        />
      ) : null}

      {listingReportItem ? (
        <ReportModal
          side="worker"
          categories={listingReportCategories}
          subjectName={listingReportItem.business.name}
          shiftTitle={listingReportItem.shift.title}
          isSubmitting={listingReportSubmitting}
          errorMessage={listingReportError}
          onClose={() => {
            if (!listingReportSubmitting) setListingReportItem(null)
          }}
          onSubmit={(input) => void handleSubmitListingReport(input)}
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
            if (!trustReportSubmitting) closeOverlay('report')
          }}
          onSubmit={(input) => void handleCreateTrustReport(input)}
        />
      ) : null}

      {session && phoneGateAction ? (
        <PhoneVerificationModal
          requiredActionLabel={getPhoneRequiredActionLabel(phoneGateAction)}
          onClose={() => closeOverlay('phone-verification')}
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
  onOpenWorkplace: (item: ShiftFeedItem) => void
  onRetry: () => void
  hasMore?: boolean
  onLoadMore?: () => void
  loadingMore?: boolean
}

const workerFeedBrowseCopy: ShiftBrowseCopy = {
  kicker: 'Ca dành cho bạn',
  heading: 'Ca sắp tới',
  loading: 'Đang tải các ca đang mở…',
  loadErrorHeading: 'Chưa tải được ca',
  marketplaceEmptyHeading: 'Không có ca phù hợp với bộ lọc này',
  marketplaceEmptyBody: 'Thử chọn loại công việc khác.',
  filteredEmptyHeading: 'Không có ca phù hợp với bộ lọc này',
  filteredEmptyBody: 'Thử chọn loại công việc khác.',
  showCount: true,
}

function ShiftFeed({
  items,
  loading,
  errorMessage,
  filter,
  onFilterChange,
  onOpenShift,
  onOpenWorkplace,
  onRetry,
  hasMore = false,
  onLoadMore,
  loadingMore = false,
}: ShiftFeedProps) {
  return (
    <main className="page-container feed-page">
      <section className="feed-hero" aria-labelledby="feed-title">
        <div>
          <p className="eyebrow">Ca làm tại Huế</p>
          <h1 id="feed-title">Rảnh ca nào, làm ca đó.</h1>
          <p>Chọn ca làm phù hợp với bạn, xem rõ việc và tiền công trước khi đặt.</p>
        </div>
        <div className="feed-hero__stat">
          <strong>{items.length}</strong>
          <span>ca đang mở</span>
        </div>
      </section>

      <ShiftBrowseSection
        items={items}
        loading={loading}
        errorMessage={errorMessage}
        filter={filter}
        copy={workerFeedBrowseCopy}
        onFilterChange={onFilterChange}
        onOpenShift={onOpenShift}
        onOpenWorkplace={onOpenWorkplace}
        onRetry={onRetry}
        hasMore={hasMore}
        onLoadMore={onLoadMore}
        loadingMore={loadingMore}
      />
    </main>
  )
}

interface ShiftDetailProps {
  item: ShiftFeedItem
  bookings: ShiftBooking[]
  workerId: string
  onBack: () => void
  onBook: () => void
  onOpenWorkplace: () => void
  onAttendanceAction?: (item: MyBookingItem) => void
  onReportListing?: () => void
}

function ShiftDetail({ item, bookings, workerId, onBack, onBook, onOpenWorkplace, onAttendanceAction, onReportListing }: ShiftDetailProps) {
  const { shift, business, remainingSlots } = item
  const booking = bookings.find(
    (candidate) => candidate.shiftId === shift.id && candidate.status !== 'cancelled',
  )
  const alreadyBooked = Boolean(booking)
  const action = booking ? getWorkerShiftAction({ shift, booking }) : null
  const canConfirmAttendance = Boolean(onAttendanceAction && booking && action?.kind === 'confirm')
  const bookingGuard = getBookingGuard({
    shift,
    bookings,
    workerId,
    remainingSlots,
    isManagedByCurrentUser: Boolean(item.isManagedByCurrentUser),
  })

  const actionLabel = canConfirmAttendance
    ? action?.label ?? 'Xác nhận sẽ đi'
    : alreadyBooked
      ? 'Bạn đã đặt ca này'
      : bookingGuard.allowed
      ? 'Đặt ca này'
      : bookingGuard.reason === 'self_business'
        ? 'Ca của nơi làm việc bạn'
        : bookingGuard.reason === 'shift_full'
          ? 'Ca đã đủ người'
          : 'Ca không còn nhận đặt'
  const detailVisualPath = shift.imagePath ?? business.coverPath ?? business.avatarPath
  const detailVisualUrl = getMarketplaceMediaPublicUrl(detailVisualPath)
  const isUnverifiedWorkplace = business.trustPresentation === 'unverified'
    || (!business.trustPresentation && !business.isVerified)

  return (
    <main className="page-container detail-page">
      <button className="back-button" type="button" onClick={onBack}>
        <span aria-hidden="true">←</span>
        Danh sách ca
      </button>

      <div className="detail-layout">
        <article className="detail-content">
          <MarketplaceImage
            className="detail-hero-media"
            src={detailVisualUrl}
            alt={detailVisualUrl ? `Ảnh ca ${shift.title}` : ''}
            fallbackLabel={business.name}
            loading="eager"
          />

          <div className="detail-heading">
            <span className="shift-card__type">{jobTypeLabels[shift.jobType]}</span>
            <WorkplaceIdentity business={business} onOpen={onOpenWorkplace} compact />
            <h1>{shift.title}</h1>
            <p className="detail-address">{shift.address}</p>
          </div>

          {isUnverifiedWorkplace ? <UnverifiedWorkplaceNotice /> : null}

          <div className="detail-facts">
            <div>
              <span>Ngày làm</span>
              <strong>{formatShiftDate(shift.startsAt)}</strong>
            </div>
            <div>
              <span>Thời gian</span>
              <strong>{formatShiftTimeRangeWithDayContext(shift)}</strong>
              <small>{formatDuration(shift)}</small>
            </div>
          </div>

          <section className="detail-section">
            <h2>Công việc trong ca</h2>
            <p>{shift.description}</p>
          </section>

          <section className="detail-section detail-location-section">
            <h2>Địa điểm làm</h2>
            <WorkplaceMapPreview
              location={{
                address: shift.address,
                latitude: shift.latitude ?? null,
                longitude: shift.longitude ?? null,
              }}
              compact
            />
            {shift.locationNote ? (
              <p className="detail-location-note"><strong>Ghi chú tìm đường:</strong> {shift.locationNote}</p>
            ) : null}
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

          <button className="workplace-card workplace-card--link" type="button" onClick={onOpenWorkplace}>
            <MarketplaceImage
              className="workplace-card__visual"
              src={getMarketplaceMediaPublicUrl(business.coverPath ?? business.avatarPath)}
              alt={business.coverPath || business.avatarPath ? `Không gian ${business.name}` : ''}
              fallbackLabel={business.name}
            />
            <div className="workplace-card__identity-block">
              <WorkplaceIdentity business={business} />
              {business.shortDescription ? (
                <small className="workplace-card__description">{business.shortDescription}</small>
              ) : null}
              {business.isVerified ? (
                <small className="workplace-card__verification-note">
                  ShiftHuế đã xác minh nơi làm việc và người đăng ca.
                </small>
              ) : null}
            </div>
            <span className="workplace-card__details">
              <span>{business.address}</span>
              <strong>Xem nơi làm việc →</strong>
            </span>
          </button>
        </article>

        <aside className="booking-panel" aria-label="Thông tin đặt ca">
          <p className="booking-panel__label">Tiền công</p>
          <div className="booking-panel__pay">
            <strong>{formatVnd(shift.payAmountVnd)}</strong>
            <span>/ ca</span>
          </div>
          <p className="booking-panel__payment">
            {item.isManagedByCurrentUser
              ? 'Bạn đang quản lý nơi làm việc đăng ca này nên không thể tự đặt ca.'
              : 'Nơi làm việc trả tiền công trực tiếp sau ca.'}
          </p>
          <div className="booking-panel__divider" />
          <div className="booking-panel__row">
            <span>{formatShiftDate(shift.startsAt)}</span>
            <strong>{formatShiftTimeRangeWithDayContext(shift)}</strong>
          </div>
          <div className="booking-panel__row">
            <span>Chỗ còn lại</span>
            <strong>{remainingSlots} chỗ</strong>
          </div>
          <button
            className="primary-button primary-button--full"
            type="button"
            disabled={!canConfirmAttendance && (alreadyBooked || !bookingGuard.allowed)}
            onClick={() => {
              if (canConfirmAttendance && booking && onAttendanceAction) {
                onAttendanceAction({ ...item, booking })
                return
              }
              onBook()
            }}
          >
            {actionLabel}
          </button>
          {shift.status === 'open' && remainingSlots > 0 ? (
            <ShiftShareButton
              shift={shift}
              businessName={business.name}
              remainingSlots={remainingSlots}
              className="secondary-button primary-button--full"
            />
          ) : null}
          {onReportListing ? (
            <button className="text-button" type="button" onClick={onReportListing}>
              Báo cáo tin đăng
            </button>
          ) : null}
          <p className="booking-panel__free">Không thu phí đặt ca</p>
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
  activeTab: MyShiftGroupKey
  onTabChange: (tab: MyShiftGroupKey) => void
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
  activeTab,
  onTabChange,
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
  const groupedItems = useMemo(() => groupMyShifts(items), [items])
  const visibleItems = groupedItems[activeTab]

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(intervalId)
  }, [])

  if (!session) {
    return (
      <main className="page-container empty-state">
        <p className="eyebrow">Ca của tôi</p>
        <h1>Đăng nhập để xem các ca bạn đã đặt</h1>
        <button className="primary-button" type="button" onClick={onLogin}>Đăng nhập</button>
      </main>
    )
  }

  return (
    <main className="page-container my-shifts-page">
      <section className="my-shifts-heading">
        <div>
          <p className="eyebrow">Ca của tôi</p>
          <h1>Ca đã đặt</h1>
          <p>Xem và quản lý các ca bạn đã đặt.</p>
        </div>
        <button className="secondary-button" type="button" onClick={onBrowse}>Tìm thêm ca</button>
      </section>

      {!loading && !errorMessage && items.length > 0 ? (
        <div className="my-shifts-tabs" role="tablist" aria-label="Nhóm ca của tôi">
          {([
            ['upcoming', 'Sắp tới'],
            ['active', 'Đang làm'],
            ['past', 'Đã kết thúc'],
          ] as const).map(([key, label]) => {
            const active = activeTab === key
            return (
              <button
                key={key}
                className={active ? 'my-shifts-tab my-shifts-tab--active' : 'my-shifts-tab'}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(key)}
              >
                <span>{label}</span>
                <strong>{groupedItems[key].length}</strong>
              </button>
            )
          })}
        </div>
      ) : null}

      {loading ? (
        <div className="data-state"><strong>Đang tải ca của bạn…</strong></div>
      ) : errorMessage ? (
        <div className="data-state data-state--error">
          <strong>Chưa tải được ca của bạn</strong>
          <span>{errorMessage}</span>
          <button className="secondary-button" type="button" onClick={onRetry}>Thử lại</button>
        </div>
      ) : items.length === 0 ? (
        <div className="data-state my-shifts-empty">
          <strong>Bạn chưa đặt ca nào</strong>
          <span>Các ca bạn đặt sẽ xuất hiện ở đây.</span>
          <button className="primary-button" type="button" onClick={onBrowse}>Xem ca đang mở</button>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="data-state my-shifts-empty">
          <strong>Chưa có ca trong mục này</strong>
        </div>
      ) : (
        <div className="my-shifts-list">
          {visibleItems.map((item) => {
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
                    <span>{formatShiftTimeRangeWithDayContext(item.shift)}</span>
                    <strong>{formatVnd(item.shift.payAmountVnd)}</strong>
                  </div>
                  <p>{item.shift.address}</p>
                </button>

                {activeTab !== 'past' ? (
                  <div className={`my-shift-card__next${action.kind !== 'none' ? ' my-shift-card__next--active' : ''}`}>
                    <div>
                      <span>Việc cần làm</span>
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
                ) : (
                  <p className="my-shift-card__status-note">{action.hint}</p>
                )}

                {item.booking.status === 'completed' || trustAction.canReport || item.booking.trust?.hasReport ? (
                  <div className="my-shift-card__footer-actions">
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
                    ) : item.booking.trust?.hasReport ? (
                      <span className="trust-action-row__submitted">{trustAction.reportLabel}</span>
                    ) : null}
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
