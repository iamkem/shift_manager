import { useState, type FormEvent } from 'react'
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

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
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
      <button className="back-button" type="button" onClick={onBack} disabled={isSaving || avatarBusy}>
        <span aria-hidden="true">←</span>
        Tài khoản
      </button>

      <section className="worker-profile-editor__heading">
        <div>
          <p className="eyebrow">Hồ sơ người làm</p>
          <h1>Thông tin nơi làm việc có thể xem</h1>
          <p>Thêm vài thông tin ngắn để nơi làm việc dễ nhận ra bạn hơn khi quản lý ca.</p>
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
            <input value={profile.displayName} readOnly aria-readonly="true" />
            <small>Tên tài khoản hiện tại. Phần này chưa chỉnh trong hồ sơ người làm.</small>
          </label>
        </section>

        <section className="worker-profile-editor__section">
          <label>
            <span>Giới thiệu ngắn</span>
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

        <section className="worker-profile-editor__section">
          <div className="worker-profile-editor__field-heading">
            <strong>Kỹ năng</strong>
            <span>Chọn những công việc bạn đã quen hoặc muốn nhận.</span>
          </div>
          <div className="worker-profile-editor__skills">
            {skillOptions.map((skill) => (
              <label key={skill.value} className="worker-profile-editor__skill">
                <input
                  type="checkbox"
                  checked={values.skills.includes(skill.value)}
                  disabled={isSaving}
                  onChange={() => toggleSkill(skill.value)}
                />
                <span>{skill.label}</span>
              </label>
            ))}
          </div>
        </section>

        <section className="worker-profile-editor__section">
          <label>
            <span>Trường học</span>
            <input
              value={values.school}
              placeholder="Không bắt buộc"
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
            <span>Hiển thị trường học cho nơi làm việc</span>
          </label>
        </section>

        {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}

        <div className="worker-profile-editor__actions">
          <button className="primary-button" type="submit" disabled={isSaving || avatarBusy}>
            {isSaving ? 'Đang lưu…' : 'Lưu hồ sơ'}
          </button>
        </div>
      </form>
    </main>
  )
}
