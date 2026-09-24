export type WorkerJobFilter = 'all' | 'service' | 'kitchen_support' | 'event_setup' | 'event_staff'
export type WorkerMyShiftTab = 'upcoming' | 'active' | 'past'
export type BusinessRouteTab = 'active' | 'upcoming' | 'past'
export type AdminQueueTab = 'actionable' | 'waiting' | 'completed'
export type AdminCaseView = 'profile' | 'checks' | 'history'

export type AppRoute =
  | { kind: 'feed'; job: WorkerJobFilter }
  | { kind: 'feed_shift'; shiftId: string; job: WorkerJobFilter }
  | { kind: 'my_shifts'; tab: WorkerMyShiftTab }
  | { kind: 'my_shift'; shiftId: string; tab: WorkerMyShiftTab }
  | { kind: 'account' }
  | { kind: 'account_worker_profile' }
  | { kind: 'support' }
  | { kind: 'workplace_profile'; businessId: string }
  | { kind: 'business_entry' }
  | { kind: 'business_workplace_profile_edit'; businessId: string; tab: BusinessRouteTab }
  | { kind: 'business_worker_profile'; businessId: string; workerId: string; tab: BusinessRouteTab }
  | { kind: 'business_dashboard'; businessId: string; tab: BusinessRouteTab }
  | { kind: 'business_verification'; businessId: string; tab: BusinessRouteTab }
  | { kind: 'business_shift_new'; businessId: string; tab: BusinessRouteTab }
  | { kind: 'business_shift'; businessId: string; shiftId: string; tab: BusinessRouteTab }
  | { kind: 'business_shift_edit'; businessId: string; shiftId: string; tab: BusinessRouteTab }
  | { kind: 'legacy_business_verification' }
  | { kind: 'legacy_business_shift_new' }
  | { kind: 'legacy_business_shift'; shiftId: string }
  | { kind: 'legacy_business_shift_edit'; shiftId: string }
  | { kind: 'admin_queue'; tab: AdminQueueTab }
  | { kind: 'admin_case'; caseId: string; queue: AdminQueueTab; view: AdminCaseView }
  | { kind: 'not_found' }

const workerJobs: readonly WorkerJobFilter[] = ['all', 'service', 'kitchen_support', 'event_setup', 'event_staff']
const workerTabs: readonly WorkerMyShiftTab[] = ['upcoming', 'active', 'past']
const businessTabs: readonly BusinessRouteTab[] = ['active', 'upcoming', 'past']
const adminQueueTabs: readonly AdminQueueTab[] = ['actionable', 'waiting', 'completed']
const adminCaseViews: readonly AdminCaseView[] = ['profile', 'checks', 'history']

function queryValue<T extends string>(search: string, key: string, allowed: readonly T[], fallback: T): T {
  const value = new URLSearchParams(search).get(key)
  return value && allowed.includes(value as T) ? value as T : fallback
}

function normalizedPath(pathname: string) {
  if (pathname === '/') return pathname
  return pathname.replace(/\/+$/, '') || '/'
}

function decodeSegment(value: string | undefined): string | null {
  if (!value) return null
  try {
    return decodeURIComponent(value)
  } catch {
    return null
  }
}

function encoded(value: string) {
  return encodeURIComponent(value)
}

function withSingleQuery(path: string, key: string, value: string, defaultValue: string) {
  return value === defaultValue ? path : `${path}?${key}=${encodeURIComponent(value)}`
}

function withQueries(path: string, values: Array<[key: string, value: string, defaultValue: string]>) {
  const params = new URLSearchParams()
  for (const [key, value, defaultValue] of values) {
    if (value !== defaultValue) params.set(key, value)
  }
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

export function parseAppRoute(pathname: string, search: string): AppRoute {
  const path = normalizedPath(pathname)
  const job = () => queryValue(search, 'job', workerJobs, 'all')
  const workerTab = () => queryValue(search, 'tab', workerTabs, 'upcoming')
  const businessTab = () => queryValue(search, 'tab', businessTabs, 'active')
  const adminQueue = (key = 'tab') => queryValue(search, key, adminQueueTabs, 'actionable')
  const adminView = () => queryValue(search, 'view', adminCaseViews, 'checks')

  if (path === '/') return { kind: 'feed', job: job() }

  const feedShiftMatch = path.match(/^\/shifts\/([^/]+)$/)
  if (feedShiftMatch) {
    const shiftId = decodeSegment(feedShiftMatch[1])
    return shiftId ? { kind: 'feed_shift', shiftId, job: job() } : { kind: 'not_found' }
  }

  if (path === '/my-shifts') return { kind: 'my_shifts', tab: workerTab() }
  const myShiftMatch = path.match(/^\/my-shifts\/([^/]+)$/)
  if (myShiftMatch) {
    const shiftId = decodeSegment(myShiftMatch[1])
    return shiftId ? { kind: 'my_shift', shiftId, tab: workerTab() } : { kind: 'not_found' }
  }

  if (path === '/support') return { kind: 'support' }
  if (path === '/account/profile') return { kind: 'account_worker_profile' }
  if (path === '/account') return { kind: 'account' }

  const workplaceMatch = path.match(/^\/workplaces\/([^/]+)$/)
  if (workplaceMatch) {
    const businessId = decodeSegment(workplaceMatch[1])
    return businessId ? { kind: 'workplace_profile', businessId } : { kind: 'not_found' }
  }

  if (path === '/business') return { kind: 'business_entry' }
  if (path === '/business/verification') return { kind: 'legacy_business_verification' }
  if (path === '/business/shifts/new') return { kind: 'legacy_business_shift_new' }

  const legacyBusinessEditMatch = path.match(/^\/business\/shifts\/([^/]+)\/edit$/)
  if (legacyBusinessEditMatch) {
    const shiftId = decodeSegment(legacyBusinessEditMatch[1])
    return shiftId ? { kind: 'legacy_business_shift_edit', shiftId } : { kind: 'not_found' }
  }

  const legacyBusinessShiftMatch = path.match(/^\/business\/shifts\/([^/]+)$/)
  if (legacyBusinessShiftMatch) {
    const shiftId = decodeSegment(legacyBusinessShiftMatch[1])
    return shiftId ? { kind: 'legacy_business_shift', shiftId } : { kind: 'not_found' }
  }

  const businessWorkerProfileMatch = path.match(/^\/business\/([^/]+)\/workers\/([^/]+)$/)
  if (businessWorkerProfileMatch) {
    const businessId = decodeSegment(businessWorkerProfileMatch[1])
    const workerId = decodeSegment(businessWorkerProfileMatch[2])
    return businessId && workerId
      ? { kind: 'business_worker_profile', businessId, workerId, tab: businessTab() }
      : { kind: 'not_found' }
  }

  const businessProfileEditMatch = path.match(/^\/business\/([^/]+)\/profile$/)
  if (businessProfileEditMatch) {
    const businessId = decodeSegment(businessProfileEditMatch[1])
    return businessId
      ? { kind: 'business_workplace_profile_edit', businessId, tab: businessTab() }
      : { kind: 'not_found' }
  }

  const businessVerificationMatch = path.match(/^\/business\/([^/]+)\/verification$/)
  if (businessVerificationMatch) {
    const businessId = decodeSegment(businessVerificationMatch[1])
    return businessId ? { kind: 'business_verification', businessId, tab: businessTab() } : { kind: 'not_found' }
  }

  const businessNewMatch = path.match(/^\/business\/([^/]+)\/shifts\/new$/)
  if (businessNewMatch) {
    const businessId = decodeSegment(businessNewMatch[1])
    return businessId ? { kind: 'business_shift_new', businessId, tab: businessTab() } : { kind: 'not_found' }
  }

  const businessEditMatch = path.match(/^\/business\/([^/]+)\/shifts\/([^/]+)\/edit$/)
  if (businessEditMatch) {
    const businessId = decodeSegment(businessEditMatch[1])
    const shiftId = decodeSegment(businessEditMatch[2])
    return businessId && shiftId
      ? { kind: 'business_shift_edit', businessId, shiftId, tab: businessTab() }
      : { kind: 'not_found' }
  }

  const businessShiftMatch = path.match(/^\/business\/([^/]+)\/shifts\/([^/]+)$/)
  if (businessShiftMatch) {
    const businessId = decodeSegment(businessShiftMatch[1])
    const shiftId = decodeSegment(businessShiftMatch[2])
    return businessId && shiftId
      ? { kind: 'business_shift', businessId, shiftId, tab: businessTab() }
      : { kind: 'not_found' }
  }

  const businessDashboardMatch = path.match(/^\/business\/([^/]+)$/)
  if (businessDashboardMatch) {
    const businessId = decodeSegment(businessDashboardMatch[1])
    return businessId ? { kind: 'business_dashboard', businessId, tab: businessTab() } : { kind: 'not_found' }
  }

  if (path === '/admin/businesses') return { kind: 'admin_queue', tab: adminQueue() }
  const adminCaseMatch = path.match(/^\/admin\/businesses\/([^/]+)$/)
  if (adminCaseMatch) {
    const caseId = decodeSegment(adminCaseMatch[1])
    return caseId
      ? { kind: 'admin_case', caseId, queue: adminQueue('queue'), view: adminView() }
      : { kind: 'not_found' }
  }

  return { kind: 'not_found' }
}

export function buildFeedUrl(job: WorkerJobFilter = 'all') {
  return withSingleQuery('/', 'job', job, 'all')
}

export function buildFeedShiftUrl(shiftId: string, job: WorkerJobFilter = 'all') {
  return withSingleQuery(`/shifts/${encoded(shiftId)}`, 'job', job, 'all')
}

export function buildMyShiftsUrl(tab: WorkerMyShiftTab = 'upcoming') {
  return withSingleQuery('/my-shifts', 'tab', tab, 'upcoming')
}

export function buildMyShiftUrl(shiftId: string, tab: WorkerMyShiftTab = 'upcoming') {
  return withSingleQuery(`/my-shifts/${encoded(shiftId)}`, 'tab', tab, 'upcoming')
}

export function buildAccountUrl() {
  return '/account'
}

export function buildSupportUrl() {
  return '/support'
}

export function buildAccountWorkerProfileUrl() {
  return '/account/profile'
}

export function buildWorkplaceUrl(businessId: string) {
  return `/workplaces/${encoded(businessId)}`
}

export function buildBusinessWorkerProfileUrl(
  businessId: string,
  workerId: string,
  tab: BusinessRouteTab = 'active',
) {
  return withSingleQuery(`/business/${encoded(businessId)}/workers/${encoded(workerId)}`, 'tab', tab, 'active')
}

export function buildBusinessWorkplaceProfileEditUrl(businessId: string, tab: BusinessRouteTab = 'active') {
  return withSingleQuery(`/business/${encoded(businessId)}/profile`, 'tab', tab, 'active')
}

export function buildBusinessDashboardUrl(businessId: string, tab: BusinessRouteTab = 'active') {
  return withSingleQuery(`/business/${encoded(businessId)}`, 'tab', tab, 'active')
}

export function buildBusinessVerificationUrl(businessId: string, tab: BusinessRouteTab = 'active') {
  return withSingleQuery(`/business/${encoded(businessId)}/verification`, 'tab', tab, 'active')
}

export function buildBusinessShiftNewUrl(businessId: string, tab: BusinessRouteTab = 'active') {
  return withSingleQuery(`/business/${encoded(businessId)}/shifts/new`, 'tab', tab, 'active')
}

export function buildBusinessShiftUrl(businessId: string, shiftId: string, tab: BusinessRouteTab = 'active') {
  return withSingleQuery(`/business/${encoded(businessId)}/shifts/${encoded(shiftId)}`, 'tab', tab, 'active')
}

export function buildBusinessShiftEditUrl(businessId: string, shiftId: string, tab: BusinessRouteTab = 'active') {
  return withSingleQuery(`/business/${encoded(businessId)}/shifts/${encoded(shiftId)}/edit`, 'tab', tab, 'active')
}

export function buildAdminQueueUrl(tab: AdminQueueTab = 'actionable') {
  return withSingleQuery('/admin/businesses', 'tab', tab, 'actionable')
}

export function buildAdminCaseUrl(
  caseId: string,
  queue: AdminQueueTab = 'actionable',
  view: AdminCaseView = 'checks',
) {
  return withQueries(`/admin/businesses/${encoded(caseId)}`, [
    ['queue', queue, 'actionable'],
    ['view', view, 'checks'],
  ])
}

export function getRouteBackFallback(route: AppRoute): string | null {
  if (route.kind === 'feed_shift') return buildFeedUrl(route.job)
  if (route.kind === 'my_shift') return buildMyShiftsUrl(route.tab)
  if (route.kind === 'account_worker_profile') return buildAccountUrl()
  if (
    route.kind === 'business_workplace_profile_edit'
    || route.kind === 'business_worker_profile'
    || route.kind === 'business_verification'
    || route.kind === 'business_shift_new'
    || route.kind === 'business_shift'
  ) {
    return buildBusinessDashboardUrl(route.businessId, route.tab)
  }
  if (route.kind === 'business_shift_edit') {
    return buildBusinessShiftUrl(route.businessId, route.shiftId, route.tab)
  }
  if (route.kind === 'admin_case') return buildAdminQueueUrl(route.queue)
  return null
}

export function getActiveTopbarSection(route: AppRoute): 'my_shifts' | 'business' | 'admin' | 'account' | null {
  if (route.kind === 'account' || route.kind === 'account_worker_profile') return 'account'
  if (route.kind === 'my_shifts' || route.kind === 'my_shift') return 'my_shifts'
  if (route.kind.startsWith('business_') || route.kind.startsWith('legacy_business_')) return 'business'
  if (route.kind === 'admin_queue' || route.kind === 'admin_case') return 'admin'
  return null
}
