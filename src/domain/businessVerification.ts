export type BusinessVerificationStatus =
  | 'draft'
  | 'pending'
  | 'needs_info'
  | 'verified'
  | 'under_review'
  | 'revoked'
  | 'rejected'

export type BusinessOrganizationType = 'company' | 'household_business' | 'other'
export type BusinessRepresentativeRelationship = 'owner' | 'legal_representative' | 'authorized_manager'
export type AuthorityProofMethod =
  | 'registered_owner'
  | 'official_contact_confirmation'
  | 'business_domain_email'
  | 'written_authorization'
  | 'other'

export type VerificationEvidenceKind =
  | 'business_registration'
  | 'hiring_authority'
  | 'location'
  | 'identity'
  | 'other'

export interface BusinessVerificationFormValues {
  legalName: string
  organizationType: BusinessOrganizationType
  registrationId: string
  operatingAddress: string
  googleMapsUrl: string
  websiteUrl: string
  facebookUrl: string
  representativeRelationship: BusinessRepresentativeRelationship
  authorityProofMethods: AuthorityProofMethod[]
  explanation: string
  evidenceIds: string[]
}

export interface VerificationStatusPresentation {
  label: string
  description: string
}

export interface VerificationEvidencePresentation {
  label: string
  description: string
}

const statusPresentation: Record<BusinessVerificationStatus, VerificationStatusPresentation> = {
  draft: {
    label: 'Chưa gửi',
    description: 'Gửi thông tin để ShiftHuế kiểm tra nơi làm việc.',
  },
  pending: {
    label: 'Chờ kiểm tra',
    description: 'ShiftHuế đang kiểm tra thông tin bạn đã gửi.',
  },
  needs_info: {
    label: 'Cần bổ sung',
    description: 'ShiftHuế cần thêm một số thông tin trước khi tiếp tục.',
  },
  verified: {
    label: 'Đã xác minh',
    description: 'Nơi làm việc đã hoàn tất bước kiểm tra của ShiftHuế.',
  },
  under_review: {
    label: 'Đang xem xét',
    description: 'ShiftHuế đang kiểm tra lại thông tin của nơi làm việc.',
  },
  revoked: {
    label: 'Đã thu hồi',
    description: 'Trạng thái xác minh của nơi làm việc hiện không còn hiệu lực.',
  },
  rejected: {
    label: 'Chưa được xác minh',
    description: 'Hồ sơ hiện chưa đáp ứng để được xác minh.',
  },
}

const evidencePresentation: Record<VerificationEvidenceKind, VerificationEvidencePresentation> = {
  business_registration: {
    label: 'Thông tin đăng ký kinh doanh',
    description: 'Giấy tờ hoặc thông tin giúp xác nhận nơi làm việc là có thật.',
  },
  hiring_authority: {
    label: 'Quyền tuyển người',
    description: 'Thông tin giúp xác nhận bạn được phép tuyển người cho nơi làm việc này.',
  },
  location: {
    label: 'Địa điểm làm việc',
    description: 'Ảnh hoặc thông tin giúp xác nhận nơi người làm sẽ đến làm.',
  },
  identity: {
    label: 'Giấy tờ xác nhận danh tính',
    description: 'Chỉ gửi khi ShiftHuế yêu cầu bổ sung cho hồ sơ này.',
  },
  other: {
    label: 'Thông tin khác',
    description: 'Tài liệu khác có thể giúp ShiftHuế kiểm tra hồ sơ.',
  },
}

export function validateBusinessVerificationForm(values: BusinessVerificationFormValues): string | null {
  if (!values.legalName.trim()) return 'VERIFICATION_LEGAL_NAME_REQUIRED'
  if (!values.organizationType) return 'VERIFICATION_ORGANIZATION_TYPE_REQUIRED'
  if (!values.operatingAddress.trim()) return 'VERIFICATION_ADDRESS_REQUIRED'
  if (!values.representativeRelationship) return 'VERIFICATION_REPRESENTATIVE_REQUIRED'
  if (values.authorityProofMethods.length === 0) return 'VERIFICATION_AUTHORITY_PROOF_REQUIRED'
  return null
}

export function getBusinessVerificationStatusPresentation(
  status: BusinessVerificationStatus,
): VerificationStatusPresentation {
  return statusPresentation[status]
}

export function getVerificationEvidenceKindPresentation(
  kind: VerificationEvidenceKind,
): VerificationEvidencePresentation {
  return evidencePresentation[kind]
}

export function getBusinessVerificationPrimaryAction(
  status: BusinessVerificationStatus,
): string | null {
  if (status === 'draft') return 'Xác minh nơi làm việc'
  if (status === 'needs_info') return 'Bổ sung thông tin'
  if (status === 'rejected') return 'Gửi lại yêu cầu'
  return null
}

export function canOwnerSubmitVerification(status: BusinessVerificationStatus): boolean {
  return status === 'draft' || status === 'needs_info' || status === 'rejected'
}
