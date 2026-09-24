export type SupportKind = 'feedback' | 'contact'

export interface SupportValues {
  kind: SupportKind
  subject: string
  message: string
}

export const SUPPORT_SUBJECT_MAX = 120
export const SUPPORT_MESSAGE_MAX = 3000

export function validateSupportValues(values: SupportValues): string | null {
  const subject = values.subject.trim()
  const message = values.message.trim()
  if (values.kind !== 'feedback' && values.kind !== 'contact') return 'Hãy chọn loại nội dung bạn muốn gửi.'
  if (subject.length < 3 || subject.length > SUPPORT_SUBJECT_MAX) return 'Tiêu đề cần từ 3 đến 120 ký tự.'
  if (message.length < 10 || message.length > SUPPORT_MESSAGE_MAX) return 'Nội dung cần từ 10 đến 3.000 ký tự.'
  return null
}
