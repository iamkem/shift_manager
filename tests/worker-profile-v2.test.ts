import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import {
  getWorkerReliabilityCopy,
  mapBusinessWorkerProfile,
  mapMyWorkerProfile,
} from '../src/domain/workerProfile.ts'

const dataSource = readFileSync(new URL('../src/data/workerProfileData.ts', import.meta.url), 'utf8')
const avatarUrl = new URL('../src/components/WorkerAvatar.tsx', import.meta.url)
const editorUrl = new URL('../src/components/WorkerProfileEditor.tsx', import.meta.url)
const avatarSource = existsSync(avatarUrl) ? readFileSync(avatarUrl, 'utf8') : ''
const editorSource = existsSync(editorUrl) ? readFileSync(editorUrl, 'utf8') : ''

test('maps my worker profile without inventing optional fields', () => {
  const profile = mapMyWorkerProfile({
    worker_id: 'w1',
    display_name: 'Minh',
    avatar_path: null,
    bio: null,
    school: 'ĐH Huế',
    show_school: false,
    skills: ['service'],
    completed_shifts: 4,
    punctuality_rate: 100,
  })

  assert.deepEqual(profile, {
    id: 'w1',
    displayName: 'Minh',
    avatarPath: undefined,
    bio: undefined,
    school: 'ĐH Huế',
    showSchool: false,
    skills: ['service'],
    completedShifts: 4,
    punctualityRate: 100,
  })
})

test('business basic profile hides relationship signals until there is workplace history', () => {
  const basic = mapBusinessWorkerProfile({
    worker_id: 'w1',
    display_name: 'Minh',
    avatar_path: null,
    bio: 'Đã từng phục vụ quán cà phê',
    school: null,
    skills: ['service'],
    has_relationship: false,
    completed_shifts: null,
    recent_late_cancellations: null,
    recent_no_shows: null,
    workplace_history: [],
  })

  assert.equal(basic.hasRelationship, false)
  assert.equal(basic.completedShifts, undefined)
  assert.equal(basic.recentLateCancellations, undefined)
  assert.equal(basic.recentNoShows, undefined)
  assert.deepEqual(basic.workplaceHistory, [])
  assert.equal(getWorkerReliabilityCopy(basic), null)
})

test('business relationship profile uses concrete recent signals instead of a score', () => {
  const profile = mapBusinessWorkerProfile({
    worker_id: 'w2',
    display_name: 'An',
    avatar_path: 'workers/w2/avatar/a.webp',
    bio: null,
    school: 'ĐH Khoa học Huế',
    skills: ['event_staff'],
    has_relationship: true,
    completed_shifts: 7,
    recent_late_cancellations: 1,
    recent_no_shows: 0,
    workplace_history: [
      {
        shift_id: 's1',
        title: 'Hỗ trợ sự kiện',
        starts_at: '2026-09-10T10:00:00Z',
        booking_status: 'completed',
      },
    ],
  })

  assert.equal(profile.completedShifts, 7)
  assert.equal(profile.workplaceHistory[0]?.shiftId, 's1')
  assert.equal(getWorkerReliabilityCopy(profile), '1 lần huỷ sát giờ trong 90 ngày gần đây')
})

test('no-show copy takes priority when both recent signals exist', () => {
  const profile = mapBusinessWorkerProfile({
    worker_id: 'w3',
    display_name: 'Lan',
    avatar_path: null,
    bio: null,
    school: null,
    skills: [],
    has_relationship: true,
    completed_shifts: 2,
    recent_late_cancellations: 1,
    recent_no_shows: 2,
    workplace_history: [],
  })

  assert.equal(getWorkerReliabilityCopy(profile), '2 lần vắng mặt trong 90 ngày gần đây')
})

test('worker self profile UI keeps avatar private and reliability read-only', () => {
  assert.match(avatarSource, /displayName/)
  assert.match(avatarSource, /signedUrl/)
  assert.doesNotMatch(avatarSource, /getPublicUrl|marketplace-media/)

  assert.match(editorSource, /Ảnh đại diện/)
  assert.match(editorSource, /Giới thiệu ngắn/)
  assert.match(editorSource, /Kỹ năng/)
  assert.match(editorSource, /Hiển thị trường học cho nơi làm việc/)
  assert.match(editorSource, /maxLength=\{300\}/)
  assert.doesNotMatch(editorSource, /Đúng giờ|punctuality|completedShifts|Đánh giá|rating/i)
})

test('worker profile data layer keeps private avatar flow signed and short-lived', () => {
  assert.match(dataSource, /rpc\('get_my_worker_profile'/)
  assert.match(dataSource, /rpc\('save_my_worker_profile'/)
  assert.match(dataSource, /rpc\('get_worker_profile_for_business'/)
  assert.match(dataSource, /prepare_worker_avatar_upload/)
  assert.match(dataSource, /finalize_worker_avatar_upload/)
  assert.match(dataSource, /clear_worker_avatar/)
  assert.match(dataSource, /from\('worker-media'\)/)
  assert.match(dataSource, /createSignedUrl\(storagePath, 15 \* 60\)/)
  assert.match(dataSource, /prepareMarketplaceImage\(rawFile, 1200\)/)
  assert.doesNotMatch(dataSource, /getPublicUrl|localStorage|email|phone/)
})
