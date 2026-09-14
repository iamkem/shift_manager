interface PushPromptProps {
  open: boolean
  busy: boolean
  errorMessage: string | null
  onEnable: () => void
  onLater: () => void
}

export function PushPrompt({ open, busy, errorMessage, onEnable, onLater }: PushPromptProps) {
  if (!open) return null

  return (
    <div className="push-prompt" role="dialog" aria-label="Bật thông báo quan trọng">
      <div className="push-prompt__copy">
        <strong>Đừng bỏ lỡ thay đổi về ca</strong>
        <p>ShiftHuế có thể báo khi ca bị thay đổi, sắp bắt đầu hoặc bị huỷ.</p>
        {errorMessage ? <p className="push-prompt__error">{errorMessage}</p> : null}
      </div>
      <div className="push-prompt__actions">
        <button className="primary-button" type="button" onClick={onEnable} disabled={busy}>
          {busy ? 'Đang bật…' : 'Bật thông báo'}
        </button>
        <button className="push-prompt__later" type="button" onClick={onLater} disabled={busy}>
          Để sau
        </button>
      </div>
    </div>
  )
}
