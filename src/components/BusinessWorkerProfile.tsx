import type { BusinessWorkerProfile as BusinessWorkerProfileData } from '../domain/workerProfile.ts'
import { getWorkerReliabilityCopy } from '../domain/workerProfile.ts'
import { formatShiftDate, jobTypeLabels } from '../domain/presentation.ts'
import { WorkerAvatar } from './WorkerAvatar.tsx'

interface BusinessWorkerProfileProps {
  profile: BusinessWorkerProfileData
  avatarUrl?: string | null
  onBack: () => void
}

const bookingStatusLabels = {
  booked: 'Đã đặt',
  confirmed: 'Đã xác nhận',
  cancelled: 'Đã huỷ',
  checked_in: 'Đã đến nơi',
  completed: 'Hoàn thành',
  no_show: 'Vắng mặt',
} as const

export function BusinessWorkerProfile({ profile, avatarUrl, onBack }: BusinessWorkerProfileProps) {
  const reliabilityCopy = getWorkerReliabilityCopy(profile)

  return (
    <main className="page-container business-worker-profile">
      <button className="back-button" type="button" onClick={onBack}>
        <span aria-hidden="true">←</span>
        Nơi làm việc
      </button>

      <section className="business-worker-profile__hero">
        <WorkerAvatar
          displayName={profile.displayName}
          signedUrl={avatarUrl}
          className="business-worker-profile__avatar"
        />
        <div>
          <p className="eyebrow">Hồ sơ người làm</p>
          <h1>{profile.displayName}</h1>
          {profile.bio ? <p>{profile.bio}</p> : <p>Người làm chưa thêm phần giới thiệu.</p>}
        </div>
      </section>

      <section className="business-worker-profile__section">
        <div className="business-worker-profile__section-heading">
          <h2>Thông tin</h2>
        </div>
        <dl className="business-worker-profile__facts">
          <div>
            <dt>Kỹ năng</dt>
            <dd>
              {profile.skills.length > 0
                ? profile.skills.map((skill) => jobTypeLabels[skill]).join(', ')
                : 'Chưa thêm'}
            </dd>
          </div>
          {profile.school ? (
            <div>
              <dt>Trường học</dt>
              <dd>{profile.school}</dd>
            </div>
          ) : null}
          {profile.hasRelationship && profile.completedShifts != null ? (
            <div>
              <dt>Ca đã hoàn thành</dt>
              <dd>{profile.completedShifts}</dd>
            </div>
          ) : null}
        </dl>
        {profile.hasRelationship && reliabilityCopy ? (
          <p className="business-worker-profile__signal">{reliabilityCopy}</p>
        ) : null}
      </section>

      {profile.hasRelationship ? (
        <section className="business-worker-profile__section">
          <div className="business-worker-profile__section-heading">
            <h2>Ca tại nơi làm việc của bạn</h2>
            <span>{profile.workplaceHistory.length > 0 ? `${profile.workplaceHistory.length} ca gần nhất` : 'Chưa có lịch sử ca'}</span>
          </div>
          {profile.workplaceHistory.length > 0 ? (
            <div className="business-worker-profile__history">
              {profile.workplaceHistory.map((item) => (
                <article key={item.shiftId}>
                  <div>
                    <strong>{item.title}</strong>
                    <span>{formatShiftDate(item.startsAt)}</span>
                  </div>
                  <span>{bookingStatusLabels[item.bookingStatus]}</span>
                </article>
              ))}
            </div>
          ) : (
            <p className="business-worker-profile__empty">Chưa có ca nào để hiển thị.</p>
          )}
        </section>
      ) : null}
    </main>
  )
}
