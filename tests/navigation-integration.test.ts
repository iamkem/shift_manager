import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const businessDashboardSource = readFileSync(new URL('../src/components/BusinessDashboard.tsx', import.meta.url), 'utf8')
const adminListSource = readFileSync(new URL('../src/components/AdminBusinessVerificationList.tsx', import.meta.url), 'utf8')
const adminCaseSource = readFileSync(new URL('../src/components/AdminBusinessVerificationCase.tsx', import.meta.url), 'utf8')

test('app uses the first-party URL navigation layer', () => {
  assert.match(appSource, /useAppNavigation/)
  assert.doesNotMatch(appSource, /function usePathname\(/)
})

test('unsupported routes render a global not-found state', () => {
  assert.match(appSource, /route\.kind === 'not_found'/)
  assert.match(appSource, /Không tìm thấy trang/)
  assert.match(appSource, /Về trang chính/)
})

test('worker Account profile is URL-owned under Account without a new top-level section', () => {
  assert.match(appSource, /buildAccountWorkerProfileUrl/)
  assert.match(appSource, /route\.kind === 'account_worker_profile'/)
  assert.match(appSource, /backOr\(buildAccountUrl\(\)\)/)
  assert.doesNotMatch(appSource, /activeTopbarSection === 'worker_profile'/)
})

test('worker navigation is URL-owned and distinguishes my-shift detail', () => {
  assert.match(appSource, /buildFeedUrl/)
  assert.match(appSource, /buildFeedShiftUrl/)
  assert.match(appSource, /buildMyShiftsUrl/)
  assert.match(appSource, /buildMyShiftUrl/)
  assert.match(appSource, /route\.kind === 'my_shift'/)
  assert.match(appSource, /onTabChange/)
  assert.match(appSource, /backOr\(buildMyShiftsUrl\(route\.tab\)\)/)
  assert.doesNotMatch(appSource, /const \[filter, setFilter\] = useState<ShiftFilter>/)
  assert.doesNotMatch(appSource, /const \[activeTab, setActiveTab\] = useState<MyShiftGroupKey>/)
})

test('worker my-shift detail exposes the existing reconfirm attendance action', () => {
  const myShiftRoute = appSource.slice(
    appSource.indexOf("route.kind === 'my_shift' ? ("),
    appSource.indexOf("route.kind === 'feed_shift' ? ("),
  )
  const feedShiftRoute = appSource.slice(
    appSource.indexOf("route.kind === 'feed_shift' ? ("),
    appSource.indexOf("route.kind === 'my_shift' && !session ? ("),
  )
  const shiftDetail = appSource.slice(
    appSource.indexOf('interface ShiftDetailProps'),
    appSource.indexOf('interface MyShiftsPageProps'),
  )

  assert.match(myShiftRoute, /onAttendanceAction=\{handleAttendanceRequest\}/)
  assert.doesNotMatch(feedShiftRoute, /onAttendanceAction=\{handleAttendanceRequest\}/)
  assert.match(shiftDetail, /getWorkerShiftAction/)
  assert.match(shiftDetail, /action\?\.kind === 'confirm'/)
  assert.match(shiftDetail, /onAttendanceAction\(\{ \.\.\.item, booking \}\)/)
})

test('public home does not add a new route and business acquisition uses the existing business entry', () => {
  assert.match(appSource, /navigate\('\/business'\)/)
  assert.doesNotMatch(appSource, /navigate\('\/(home|jobs|for-business)'\)/)
})

test('worker topbar active state comes from parsed route section', () => {
  assert.match(appSource, /getActiveTopbarSection\(route\)/)
  assert.match(appSource, /activeTopbarSection === 'my_shifts'/)
})

test('business dashboard tab is controlled by route context', () => {
  assert.match(businessDashboardSource, /activeShiftTab:\s*BusinessShiftGroupKey/)
  assert.match(businessDashboardSource, /onShiftTabChange:\s*\(tab:\s*BusinessShiftGroupKey\)\s*=>\s*void/)
  assert.doesNotMatch(businessDashboardSource, /useState<BusinessShiftGroupKey>\('active'\)/)
})

test('business worker profile route is scoped to current workplace and preserves back context', () => {
  assert.match(appSource, /buildBusinessWorkerProfileUrl/)
  assert.match(appSource, /route\.kind === 'business_worker_profile'/)
  assert.match(appSource, /fetchWorkerProfileForBusiness/)
  assert.match(appSource, /backOr\(buildBusinessDashboardUrl\(route\.businessId, route\.tab\)\)/)
})

test('business canonical routes use route workplace and preserve parent tab', () => {
  assert.match(appSource, /buildBusinessDashboardUrl/)
  assert.match(appSource, /buildBusinessShiftUrl/)
  assert.match(appSource, /buildBusinessShiftEditUrl/)
  assert.match(appSource, /buildBusinessShiftNewUrl/)
  assert.match(appSource, /buildBusinessVerificationUrl/)
  assert.match(appSource, /route\.kind === 'business_dashboard'/)
  assert.match(appSource, /routeBusinessId/)
  assert.match(appSource, /backOr\(buildBusinessDashboardUrl/)
})

test('business mutation success replaces transient pages instead of stacking them', () => {
  const saveShift = appSource.slice(
    appSource.indexOf('async function handleSaveBusinessShift'),
    appSource.indexOf('async function handleUploadBusinessVerificationEvidence'),
  )
  const submitVerification = appSource.slice(
    appSource.indexOf('async function handleSubmitBusinessVerification'),
    appSource.indexOf('async function handleCreateBusiness'),
  )
  const cancellation = appSource.slice(
    appSource.indexOf('async function handleConfirmBusinessCancellation'),
    appSource.indexOf('function handleWorkerReviewRequest'),
  )

  assert.match(saveShift, /replace\(buildBusinessShiftUrl/)
  assert.match(submitVerification, /replace\(buildBusinessDashboardUrl/)
  assert.match(cancellation, /navigateAfterOverlay\('replace', buildBusinessDashboardUrl/)
})

test('admin queue and case tabs are controlled by route context', () => {
  assert.match(adminListSource, /activeTab:\s*AdminQueueTab/)
  assert.match(adminListSource, /onTabChange:\s*\(tab:\s*AdminQueueTab\)\s*=>\s*void/)
  assert.doesNotMatch(adminListSource, /useState<AdminQueueTab>/)
  assert.match(adminCaseSource, /activeTab:\s*AdminCaseView/)
  assert.match(adminCaseSource, /onTabChange:\s*\(tab:\s*AdminCaseView\)\s*=>\s*void/)
  assert.doesNotMatch(adminCaseSource, /useState<AdminCaseTab>/)
})

test('admin navigation preserves queue and case view in URL', () => {
  assert.match(appSource, /buildAdminQueueUrl/)
  assert.match(appSource, /buildAdminCaseUrl/)
  assert.match(appSource, /route\.kind === 'admin_queue'/)
  assert.match(appSource, /route\.kind === 'admin_case'/)
  assert.match(appSource, /backOr\(buildAdminQueueUrl\(route\.queue\)\)/)
})

test('blocking overlays use one centralized browser-history integration', () => {
  assert.match(appSource, /const activeOverlay\s*=/)
  assert.match(appSource, /pushOverlay\(activeOverlay\)/)
  assert.match(appSource, /popSequence/)
  assert.match(appSource, /clearActiveOverlayState/)
  assert.doesNotMatch(appSource, /window\.addEventListener\('popstate'/)
})

test('sign out replaces the protected route instead of pushing home', () => {
  const signOut = appSource.slice(
    appSource.indexOf('async function handleSignOut'),
    appSource.indexOf('return (', appSource.indexOf('async function handleSignOut')),
  )

  assert.match(signOut, /replace\('\/'\)/)
  assert.doesNotMatch(signOut, /navigate\('\/'\)/)
})

test('route changes from an overlay settle the overlay before navigating', () => {
  assert.match(appSource, /pendingOverlayNavigationRef/)
  assert.match(appSource, /navigateAfterOverlay/)

  const createBusiness = appSource.slice(
    appSource.indexOf('async function handleCreateBusiness'),
    appSource.indexOf('async function performAcceptBusinessInvite'),
  )
  const businessCancellation = appSource.slice(
    appSource.indexOf('async function handleConfirmBusinessCancellation'),
    appSource.indexOf('function handleWorkerReviewRequest'),
  )

  assert.match(createBusiness, /navigateAfterOverlay\('replace'/)
  assert.match(businessCancellation, /navigateAfterOverlay\('replace'/)
})

test('business error fallbacks replace the invalid child route instead of stacking it', () => {
  const childRoutes = appSource.slice(
    appSource.indexOf("      ) : isBusinessCreateRoute ? ("),
    appSource.indexOf("      ) : route.kind === 'not_found' ? ("),
  )

  assert.doesNotMatch(childRoutes, /onClick=\{\(\) => navigate\('\/business'\)\}>Quay lại nơi làm việc/)
  assert.match(childRoutes, /onClick=\{\(\) => replace\('\/business'\)\}>Quay lại nơi làm việc/)
})
