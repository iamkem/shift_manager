import { useState, type FormEvent } from 'react'
import { getSupportErrorMessage, submitSupportRequest } from '../data/supportData.ts'
import {
  SUPPORT_MESSAGE_MAX,
  SUPPORT_SUBJECT_MAX,
  validateSupportValues,
  type SupportKind,
  type SupportValues,
} from '../domain/support.ts'

interface SupportPageProps {
  signedIn: boolean
  onBack: () => void
  onLogin: () => void
}

const initialValues: SupportValues = { kind: 'feedback', subject: '', message: '' }

export function SupportPage({ signedIn, onBack, onLogin }: SupportPageProps) {
  const [values, setValues] = useState<SupportValues>(initialValues)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  function updateField<K extends keyof SupportValues>(key: K, value: SupportValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    setErrorMessage(null)
    setSent(false)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting || !signedIn) return
    const issue = validateSupportValues(values)
    if (issue) {
      setErrorMessage(issue)
      return
    }
    setSubmitting(true)
    setErrorMessage(null)
    try {
      await submitSupportRequest(values)
      setValues((current) => ({ ...current, subject: '', message: '' }))
      setSent(true)
    } catch (error) {
      setErrorMessage(getSupportErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="page-container support-page">
      <button className="back-button" type="button" onClick={onBack}>
        <span aria-hidden="true">←</span> Quay lại
      </button>
      <header className="support-page__heading">
        <p className="eyebrow">ShiftHuế luôn lắng nghe</p>
        <h1>Góp ý &amp; liên hệ</h1>
        <p>Bạn có ý tưởng giúp ShiftHuế tốt hơn, hay cần trao đổi về một vấn đề? Gửi lời nhắn cho chúng mình tại đây nhé.</p>
      </header>

      <section className="support-page__contact" aria-label="Email liên hệ ShiftHuế">
        <div>
          <strong>Email liên hệ chính thức</strong>
          <a href="mailto:hello@shifthue.vn">hello@shifthue.vn</a>
          <p>Bạn có thể gửi email trực tiếp hoặc dùng biểu mẫu bên dưới.</p>
        </div>
        <a className="secondary-button support-page__contact-action" href="mailto:hello@shifthue.vn">Gửi email</a>
      </section>

      <section className="support-page__panel" aria-labelledby="support-form-heading">
        <h2 id="support-form-heading">Gửi lời nhắn</h2>
        {!signedIn ? (
          <div className="support-page__login">
            <p>Đăng nhập để gửi góp ý hoặc liên hệ với ShiftHuế. Nhờ vậy, chúng mình có thể xác định tài khoản để trao đổi thêm khi cần.</p>
            <button className="primary-button" type="button" onClick={onLogin}>Đăng nhập để gửi</button>
          </div>
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)}>
            <fieldset className="support-page__kinds" disabled={submitting}>
              <legend>Bạn muốn gửi nội dung gì?</legend>
              <label className={values.kind === 'feedback' ? 'support-page__kind support-page__kind--active' : 'support-page__kind'}>
                <input type="radio" name="kind" value="feedback" checked={values.kind === 'feedback'} onChange={() => updateField('kind', 'feedback' as SupportKind)} />
                <span><strong>Góp ý</strong><small>Ý tưởng, đề xuất cải thiện hoặc báo lỗi ứng dụng</small></span>
              </label>
              <label className={values.kind === 'contact' ? 'support-page__kind support-page__kind--active' : 'support-page__kind'}>
                <input type="radio" name="kind" value="contact" checked={values.kind === 'contact'} onChange={() => updateField('kind', 'contact' as SupportKind)} />
                <span><strong>Liên hệ</strong><small>Câu hỏi, hợp tác hoặc vấn đề cần trao đổi</small></span>
              </label>
            </fieldset>
            <label className="support-page__field">
              <span>Tiêu đề <span aria-hidden="true">*</span></span>
              <input type="text" required minLength={3} maxLength={SUPPORT_SUBJECT_MAX} value={values.subject} onChange={(event) => updateField('subject', event.target.value)} disabled={submitting} placeholder="Ví dụ: Góp ý về trang tìm ca" />
            </label>
            <label className="support-page__field">
              <span>Nội dung <span aria-hidden="true">*</span></span>
              <textarea required rows={6} minLength={10} maxLength={SUPPORT_MESSAGE_MAX} value={values.message} onChange={(event) => updateField('message', event.target.value)} disabled={submitting} placeholder="Bạn muốn ShiftHuế biết điều gì?" />
              <small>{values.message.length.toLocaleString('vi-VN')}/{SUPPORT_MESSAGE_MAX.toLocaleString('vi-VN')} ký tự</small>
            </label>
            <p className="support-page__reply">Nếu cần trao đổi thêm, ShiftHuế sẽ liên hệ lại qua email đăng nhập của bạn.</p>
            {errorMessage ? <p className="support-page__error" role="alert">{errorMessage}</p> : null}
            {sent ? <p className="support-page__success" role="status">Đã nhận được lời nhắn của bạn. Cảm ơn bạn đã dành thời gian góp ý cho ShiftHuế!</p> : null}
            <button className="primary-button support-page__submit" type="submit" disabled={submitting}>
              {submitting ? 'Đang gửi…' : 'Gửi lời nhắn'}
            </button>
          </form>
        )}
      </section>
      <p className="support-page__note">Nếu có vấn đề về một ca làm cụ thể, bạn cũng có thể dùng mục Báo cáo ở chi tiết ca để gửi thông tin liên quan.</p>
    </main>
  )
}
