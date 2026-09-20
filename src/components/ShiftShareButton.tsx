import { useState } from 'react'
import type { Shift } from '../domain/models.ts'
import { buildShiftShareCopyText, buildShiftShareData } from '../domain/shiftShare.ts'

interface ShiftShareButtonProps {
  shift: Shift
  businessName: string
  remainingSlots: number
  className?: string
}

function isShareCancelled(error: unknown) {
  return error instanceof DOMException && error.name === 'AbortError'
}

export function ShiftShareButton({
  shift,
  businessName,
  remainingSlots,
  className = 'secondary-button',
}: ShiftShareButtonProps) {
  const [status, setStatus] = useState<'idle' | 'link-copied' | 'content-copied' | 'error'>('idle')
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  async function handleShare() {
    const data = buildShiftShareData({
      shift,
      businessName,
      remainingSlots,
      origin: window.location.origin,
    })

    setStatus('idle')

    if (canNativeShare) {
      try {
        await navigator.share({ url: data.url })
        return
      } catch (error) {
        if (isShareCancelled(error)) return
      }
    }

    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard_unavailable')
      await navigator.clipboard.writeText(data.url)
      setStatus('link-copied')
    } catch {
      setStatus('error')
    }
  }

  async function handleCopyContent() {
    const content = buildShiftShareCopyText({
      shift,
      businessName,
      remainingSlots,
      origin: window.location.origin,
    })

    setStatus('idle')

    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard_unavailable')
      await navigator.clipboard.writeText(content)
      setStatus('content-copied')
    } catch {
      setStatus('error')
    }
  }

  return (
    <div className="shift-share">
      <button className={className} type="button" onClick={() => void handleShare()}>
        {canNativeShare ? 'Chia sẻ ca' : 'Sao chép liên kết'}
      </button>
      <button className="text-button shift-share__copy-content" type="button" onClick={() => void handleCopyContent()}>
        Sao chép nội dung
      </button>
      <span className="shift-share__status" aria-live="polite">
        {status === 'link-copied'
          ? 'Đã sao chép liên kết'
          : status === 'content-copied'
            ? 'Đã sao chép nội dung'
            : status === 'error'
              ? 'Chưa sao chép được. Hãy thử lại.'
              : ''}
      </span>
    </div>
  )
}
