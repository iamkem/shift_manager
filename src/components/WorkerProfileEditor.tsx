import { useEffect, useState, type FormEvent } from 'react'
import type { JobType } from '../domain/models.ts'
import type { MyWorkerProfile, WorkerProfileValues } from '../domain/workerProfile.ts'
import { WorkerAvatar } from './WorkerAvatar.tsx'

interface WorkerProfileEditorProps {
  profile: MyWorkerProfile
  avatarUrl?: string | null
  isSaving: boolean
  avatarBusy: boolean
  errorMessage?: string | null
  onBack: () => void
  onSave: (values: WorkerProfileValues) => void
  onAvatarChange: (file: File) => void
  onAvatarRemove: () => void
}

const skillOptions: Array<{ value: JobType; label: string }> = [
  { value: 'service', label: 'Phục vụ' },
  { value: 'kitchen_support', label: 'Phụ bếp' },
  { value: 'event_setup', label: 'Chuẩn bị / dọn sự kiện' },
  { value: 'event_staff', label: 'Nhân sự sự kiện' },
]

function initialValues(profile: MyWorkerProfile): WorkerProfileValues {
  return {
    bio: profile.bio ?? '',
    school: profile.school ?? '',
    showSchool: profile.showSchool,
    skills: profile.skills,
  }
}

function sameSkills(left: JobType[], right: JobType[]) {
  if (left.length !== right.length) return false
  const rightSet = new Set(right)
  return left.every((skill) => rightSet.has(skill))
}

function UnsavedChangesModal({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onStay()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onStay])

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onStay}>
      <section
        className="business-team-action-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="worker-profile-unsaved-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <p className="eyebrow">Thay đổi chưa lưu</p>
        <h2 id="worker-profile-unsaved-title">Rời trang mà không lưu?</h2>
        <p>Thông tin hồ sơ bạn vừa chỉnh sẽ không được giữ lại.</p>
        <div className="business-team-action-modal__buttons">
          <button className="secondary-button" type="button" onClick={onStay}>Ở lại</button>
          <button className="danger-button" type="button" onClick={onLeave}>Rời trang</button>
        </div>
      </section>
    </div>
  )
}

export function WorkerProfileEditor({
  profile,
  avatarUrl,
  isSaving,
  avatarBusy,
  errorMessage,
  onBack,
  onSave,
  onAvatarChange,
  onAvatarRemove,
}: WorkerProfileEditorProps) {
  const [values, setValues] = useState<WorkerProfileValues>(() => initialValues(profile))
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false)
  const savedValues = initialValues(profile)
  const isDirty = values.bio !== savedValues.bio
    || values.school !== savedValues.school
    || values.showSchool !== savedValues.showSchool
    || !sameSkills(values.skills, savedValues.skills)

  useEffect(() => {
    if (!isDirty) return undefined

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isDirty])

  function handleBack() {
    if (isDirty) {
      setLeaveConfirmOpen(true)
      return
    }
    onBack()
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!isDirty) return
    onSave(values)
  }

  function toggleSkill(skill: JobType) {
    setValues((current) => ({
      ...current,
      skills: current.skills.includes(skill)
        ? current.skills.filter((item) => item !== skill)
        : [...current.skills, skill],
    }))
  }

  return (
    <main className="page-container worker-profile-editor">
      <button className="back-button" type="button" onClick={handleBack} disabled={isSaving || avatarBusy}>
        <span aria-hidden="true">←</span>
        Tài khoản
      </button>

      <section className="worker-profile-editor__heading">
        <div>
          <p className="eyebrow">Hồ sơ người làm</p>
          <h1>Hồ sơ của bạn</h1>
          <p>Thêm vài thông tin để nơi làm việc hiểu bạn hơn trước khi nhận ca.</p>
        </div>
      </section>

      <form className="worker-profile-editor__form" onSubmit={handleSubmit}>
        <section className="worker-profile-editor__section worker-profile-editor__identity">
          <div className="worker-profile-editor__avatar-block">
            <WorkerAvatar displayName={profile.displayName} signedUrl={avatarUrl} className="worker-profile-editor__avatar" />
            <div>
              <strong>Ảnh đại diện</strong>
              <span>Không bắt buộc. Chọn ảnh rõ mặt để dễ nhận ra khi vào ca.</span>
              <div className="worker-profile-editor__avatar-actions">
                <label className="secondary-button worker-profile-editor__upload">
                  {avatarBusy ? 'Đang cập nhật…' : profile.avatarPath ? 'Dùng ảnh khác' : 'Thêm ảnh'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={isSaving || avatarBusy}
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      if (file) onAvatarChange(file)
                      event.currentTarget.value = ''
                    }}
                  />
                </label>
                {profile.avatarPath ? (
                  <button
                    className="text-button"
                    type="button"
                    disabled={isSaving || avatarBusy}
                    onClick={onAvatarRemove}
                  >
                    Xóa ảnh
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <label>
            <span>Tên hiển thị</span>
            <input className="worker-profile-editor__readonly" value={profile.displayName} readOnly aria-readonly="true" />
            <small>Tên này lấy từ tài khoản của bạn.</small>
          </label>
        </section>

        <section className="worker-profile-editor__section">
          <div className="worker-profile-editor__section-heading">
            <h2>Giới thiệu</h2>
            <span>Một vài dòng ngắn để nơi làm việc hiểu thêm về bạn.</span>
          </div>
          <label>
            <span className="worker-profile-editor__sr-label">Giới thiệu</span>
            <textarea
              rows={4}
              maxLength={300}
              value={values.bio}
              placeholder="Ví dụ: Mình đã từng phục vụ quán cà phê và có thể làm ca tối."
              onChange={(event) => setValues((current) => ({ ...current, bio: event.target.value }))}
              disabled={isSaving}
            />
            <small>{values.bio.length}/300</small>
          </label>
        </section>

        <section className="worker-profile-editor__section worker-profile-editor__details">
          <div className="worker-profile-editor__section-heading">
            <h2>Thông tin thêm</h2>
            <span>Một vài thông tin giúp nơi làm việc hiểu bạn hơn.</span>
          </div>

          <div className="worker-profile-editor__details-group">
            <div className="worker-profile-editor__field-heading">
              <strong>Kỹ năng</strong>
              <span>Chọn những công việc bạn đã quen hoặc muốn nhận.</span>
            </div>
            <div className="worker-profile-editor__skills">
              {skillOptions.map((skill) => {
                const selected = values.skills.includes(skill.value)
                return (
                  <label
                    key={skill.value}
                    className={`worker-profile-editor__skill${selected ? ' worker-profile-editor__skill--selected' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      disabled={isSaving}
                      onChange={() => toggleSkill(skill.value)}
                    />
                    {selected ? <span className="worker-profile-editor__skill-check" aria-hidden="true">✓</span> : null}
                    <span>{skill.label}</span>
                  </label>
                )
              })}
            </div>
          </div>

          <div className="worker-profile-editor__details-group worker-profile-editor__school">
            <label>
              <span>Trường học <small>Không bắt buộc</small></span>
              <input
                value={values.school}
                placeholder="Ví dụ: Đại học Khoa học Huế"
                disabled={isSaving}
                onChange={(event) => setValues((current) => ({ ...current, school: event.target.value }))}
              />
            </label>
            <label className="worker-profile-editor__visibility">
              <input
                type="checkbox"
                checked={values.showSchool}
                disabled={isSaving}
                onChange={(event) => setValues((current) => ({ ...current, showSchool: event.target.checked }))}
              />
              <span>Cho nơi làm việc xem trường học</span>
            </label>
          </div>
        </section>

        {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}

        <div className={`worker-profile-editor__actions${isDirty ? ' worker-profile-editor__actions--dirty' : ''}`}>
          {isDirty ? <span>Có thay đổi chưa lưu</span> : null}
          <button className="primary-button" type="submit" disabled={isSaving || avatarBusy || !isDirty}>
            {isSaving ? 'Đang lưu…' : 'Lưu hồ sơ'}
          </button>
        </div>
      </form>

      {leaveConfirmOpen ? (
        <UnsavedChangesModal
          onStay={() => setLeaveConfirmOpen(false)}
          onLeave={() => {
            setLeaveConfirmOpen(false)
            onBack()
          }}
        />
      ) : null}
    </main>
  )
}
