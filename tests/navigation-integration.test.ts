import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const businessDashboardSource = readFileSync(new URL('../src/components/BusinessDashboard.tsx', import.meta.url), 'utf8')

test('app uses the first-party URL navigation layer', () => {
  assert.match(appSource, /useAppNavigation/)
  assert.doesNotMatch(appSource, /function usePathname\(/)
})

test('unsupported routes render a global not-found state', () => {
  assert.match(appSource, /route\.kind === 'not_found'/)
  assert.match(appSource, /Không tìm thấy trang/)
  assert.match(appSource, /Về trang chính/)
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

test('worker topbar active state comes from parsed route section', () => {
  assert.match(appSource, /getActiveTopbarSection\(route\)/)
  assert.match(appSource, /activeTopbarSection === 'my_shifts'/)
})

test('business dashboard tab is controlled by route context', () => {
  assert.match(businessDashboardSource, /activeShiftTab:\s*BusinessShiftGroupKey/)
  assert.match(businessDashboardSource, /onShiftTabChange:\s*\(tab:\s*BusinessShiftGroupKey\)\s*=>\s*void/)
  assert.doesNotMatch(businessDashboardSource, /useState<BusinessShiftGroupKey>\('active'\)/)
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
  assert.match(cancellation, /replace\(buildBusinessDashboardUrl/)
})
