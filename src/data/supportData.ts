import type { SupportValues } from '../domain/support.ts'
import { validateSupportValues } from '../domain/support.ts'
import { getSupabaseClient } from '../lib/supabase.ts'

export async function submitSupportRequest(values: SupportValues): Promise<void> {
  const issue = validateSupportValues(values)
  if (issue) throw new Error(issue)
  const { error } = await getSupabaseClient().rpc('submit_support_request', {
    p_kind: values.kind,
    p_subject: values.subject.trim(),
    p_message: values.message.trim(),
  })
  if (error) throw error
}

export function getSupportErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  if (message.includes('SUPPORT_RATE_LIMIT')) return 'Bạn vừa gửi nhiều nội dung. Vui lòng thử lại sau ít phút nhé.'
  if (message.includes('SUPPORT_LOGIN_REQUIRED') || message.includes('JWT')) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để gửi.'
  if (message.includes('SUPPORT_INVALID')) return 'Nội dung chưa hợp lệ. Hãy kiểm tra lại tiêu đề và lời nhắn.'
  if (message.includes('SUPABASE_ENV_MISSING')) return 'Chưa kết nối được ShiftHuế. Vui lòng thử lại sau.'
  if (message.includes('submit_support_request') || message.includes('schema cache')) return 'Chức năng gửi nội dung chưa được bật. Vui lòng thử lại sau.'
  return 'Chưa gửi được nội dung. Hãy thử lại sau một chút nhé.'
}
