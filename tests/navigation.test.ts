import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildAccountUrl,
  buildAccountWorkerProfileUrl,
  buildSupportUrl,
  buildAdminCaseUrl,
  buildBusinessDashboardUrl,
  buildBusinessWorkerProfileUrl,
  buildBusinessWorkplaceProfileEditUrl,
  buildBusinessShiftEditUrl,
  buildBusinessShiftUrl,
  buildFeedShiftUrl,
  buildFeedUrl,
  buildMyShiftUrl,
  buildMyShiftsUrl,
  buildWorkplaceUrl,
  getActiveTopbarSection,
  getRouteBackFallback,
  parseAppRoute,
} from '../src/domain/navigation.ts'
import {
  createOverlayHistoryState,
  createPushedHistoryState,
  getOverlayFromHistoryState,
  shouldUseHistoryBack,
} from '../src/hooks/useAppNavigation.ts'

test('worker feed routes preserve job filter', () => {
  assert.deepEqual(parseAppRoute('/', '?job=service'), { kind: 'feed', job: 'service' })
  const detail = parseAppRoute('/shifts/shift-1', '?job=kitchen_support')
  assert.deepEqual(detail, { kind: 'feed_shift', shiftId: 'shift-1', job: 'kitchen_support' })
  assert.equal(buildFeedUrl('service'), '/?job=service')
  assert.equal(buildFeedShiftUrl('shift-1', 'kitchen_support'), '/shifts/shift-1?job=kitchen_support')
  assert.equal(getRouteBackFallback(detail), '/?job=kitchen_support')
})

test('worker my-shift detail preserves its parent tab and section', () => {
  const route = parseAppRoute('/my-shifts/shift-1', '?tab=past')
  assert.deepEqual(route, { kind: 'my_shift', shiftId: 'shift-1', tab: 'past' })
  assert.equal(buildMyShiftUrl('shift-1', 'past'), '/my-shifts/shift-1?tab=past')
  assert.equal(getRouteBackFallback(route), '/my-shifts?tab=past')
  assert.equal(getActiveTopbarSection(route), 'my_shifts')
  assert.equal(buildMyShiftsUrl('upcoming'), '/my-shifts')
})

test('workplace profile routes are first class without claiming a protected topbar section', () => {
  const publicRoute = parseAppRoute('/workplaces/b1', '')
  assert.deepEqual(publicRoute, { kind: 'workplace_profile', businessId: 'b1' })
  assert.equal(buildWorkplaceUrl('b 1'), '/workplaces/b%201')
  assert.equal(getRouteBackFallback(publicRoute), null)
  assert.equal(getActiveTopbarSection(publicRoute), null)

  const editorRoute = parseAppRoute('/business/b1/profile', '?tab=upcoming')
  assert.deepEqual(editorRoute, {
    kind: 'business_workplace_profile_edit',
    businessId: 'b1',
    tab: 'upcoming',
  })
  assert.equal(
    buildBusinessWorkplaceProfileEditUrl('b 1', 'past'),
    '/business/b%201/profile?tab=past',
  )
  assert.equal(
    getRouteBackFallback({ kind: 'business_workplace_profile_edit', businessId: 'b1', tab: 'past' }),
    '/business/b1?tab=past',
  )
  assert.equal(getActiveTopbarSection(editorRoute), 'business')
})

test('account route is first class and owns its topbar section', () => {
  const route = parseAppRoute('/account', '')
  assert.deepEqual(route, { kind: 'account' })
  assert.equal(buildAccountUrl(), '/account')
  assert.equal(getActiveTopbarSection(route), 'account')
  assert.equal(getRouteBackFallback(route), null)
})

test('support route is public and has a stable URL', () => {
  assert.deepEqual(parseAppRoute('/support', ''), { kind: 'support' })
  assert.equal(buildSupportUrl(), '/support')
  assert.equal(getRouteBackFallback({ kind: 'support' }), null)
  assert.equal(getActiveTopbarSection({ kind: 'support' }), null)
})

test('worker profile is a protected Account child route', () => {
  const route = parseAppRoute('/account/profile', '')
  assert.deepEqual(route, { kind: 'account_worker_profile' })
  assert.equal(buildAccountWorkerProfileUrl(), '/account/profile')
  assert.equal(getActiveTopbarSection(route), 'account')
  assert.equal(getRouteBackFallback(route), '/account')
})

test('invalid query values resolve to safe defaults', () => {
  assert.deepEqual(parseAppRoute('/', '?job=wat'), { kind: 'feed', job: 'all' })
  assert.deepEqual(parseAppRoute('/my-shifts', '?tab=wat'), { kind: 'my_shifts', tab: 'upcoming' })
  assert.deepEqual(parseAppRoute('/admin/businesses', '?tab=wat'), { kind: 'admin_queue', tab: 'actionable' })
})

test('business worker profile route stays scoped to workplace and parent tab', () => {
  const route = parseAppRoute('/business/b1/workers/w1', '?tab=past')
  assert.deepEqual(route, {
    kind: 'business_worker_profile',
    businessId: 'b1',
    workerId: 'w1',
    tab: 'past',
  })
  assert.equal(
    buildBusinessWorkerProfileUrl('b 1', 'w 1', 'past'),
    '/business/b%201/workers/w%201?tab=past',
  )
  assert.equal(getRouteBackFallback(route), '/business/b1?tab=past')
  assert.equal(getActiveTopbarSection(route), 'business')
})

test('business child route owns workplace and parent tab', () => {
  const route = parseAppRoute('/business/b2/shifts/s9/edit', '?tab=upcoming')
  assert.deepEqual(route, { kind: 'business_shift_edit', businessId: 'b2', shiftId: 's9', tab: 'upcoming' })
  assert.equal(buildBusinessDashboardUrl('b2', 'upcoming'), '/business/b2?tab=upcoming')
  assert.equal(buildBusinessShiftUrl('b2', 's9', 'upcoming'), '/business/b2/shifts/s9?tab=upcoming')
  assert.equal(buildBusinessShiftEditUrl('b2', 's9', 'upcoming'), '/business/b2/shifts/s9/edit?tab=upcoming')
  assert.equal(getRouteBackFallback(route), '/business/b2/shifts/s9?tab=upcoming')
  assert.equal(getActiveTopbarSection(route), 'business')
})

test('legacy business routes remain recognizable during migration', () => {
  assert.deepEqual(parseAppRoute('/business/verification', ''), { kind: 'legacy_business_verification' })
  assert.deepEqual(parseAppRoute('/business/shifts/new', ''), { kind: 'legacy_business_shift_new' })
  assert.deepEqual(parseAppRoute('/business/shifts/s1', ''), { kind: 'legacy_business_shift', shiftId: 's1' })
  assert.deepEqual(parseAppRoute('/business/shifts/s1/edit', ''), { kind: 'legacy_business_shift_edit', shiftId: 's1' })
})

test('admin case preserves queue and selected view', () => {
  const route = parseAppRoute('/admin/businesses/case-1', '?queue=waiting&view=history')
  assert.deepEqual(route, { kind: 'admin_case', caseId: 'case-1', queue: 'waiting', view: 'history' })
  assert.equal(buildAdminCaseUrl('case-1', 'waiting', 'history'), '/admin/businesses/case-1?queue=waiting&view=history')
  assert.equal(getRouteBackFallback(route), '/admin/businesses?tab=waiting')
  assert.equal(getActiveTopbarSection(route), 'admin')
})

test('builders encode route identifiers', () => {
  assert.equal(buildMyShiftUrl('shift / 1', 'active'), '/my-shifts/shift%20%2F%201?tab=active')
  assert.equal(buildBusinessShiftUrl('business / 1', 'shift / 2', 'active'), '/business/business%20%2F%201/shifts/shift%20%2F%202')
  assert.equal(buildAdminCaseUrl('case / 1', 'actionable', 'checks'), '/admin/businesses/case%20%2F%201')
})

test('unsupported path is global not found', () => {
  assert.deepEqual(parseAppRoute('/something-unknown', ''), { kind: 'not_found' })
})

test('pushed app state remembers the exact current URL', () => {
  assert.deepEqual(createPushedHistoryState('/my-shifts?tab=past'), {
    shiftHue: { appEntry: true, fromUrl: '/my-shifts?tab=past' },
  })
})

test('backOr only trusts ShiftHuế pushed history entries', () => {
  assert.equal(shouldUseHistoryBack({ shiftHue: { appEntry: true, fromUrl: '/my-shifts' } }), true)
  assert.equal(shouldUseHistoryBack(null), false)
  assert.equal(shouldUseHistoryBack({ shiftHue: { appEntry: true } }), false)
  assert.equal(shouldUseHistoryBack({ shiftHue: { appEntry: true, fromUrl: 'external' } }), false)
})

test('overlay history state is namespaced and carries no user data', () => {
  assert.deepEqual(createOverlayHistoryState('worker-cancellation'), {
    shiftHue: { appEntry: true, overlay: 'worker-cancellation' },
  })
})

test('overlay state is identified separately from pushed page state', () => {
  assert.equal(getOverlayFromHistoryState({ shiftHue: { appEntry: true, overlay: 'auth' } }), 'auth')
  assert.equal(getOverlayFromHistoryState({ shiftHue: { appEntry: true, fromUrl: '/' } }), null)
  assert.equal(getOverlayFromHistoryState(null), null)
})
