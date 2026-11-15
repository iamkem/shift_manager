import {
  validateBusinessVerificationForm,
  type AuthorityProofMethod,
  type BusinessOrganizationType,
  type BusinessRepresentativeRelationship,
  type BusinessVerificationFormValues,
  type BusinessVerificationStatus,
  type VerificationEvidenceKind,
} from '../domain/businessVerification.ts'
import type { WorkplaceCategory, WorkplaceMarketplaceStatus } from '../domain/workplace.ts'
import { buildGoogleMapsExternalUrl } from '../lib/maps.ts'
import { getSupabaseClient } from '../lib/supabase.ts'

const VERIFICATION_BUCKET = 'business-verification'
const MAX_EVIDENCE_FILE_SIZE = 10 * 1024 * 1024

export interface BusinessVerificationEvidence {
  id: string
  kind: VerificationEvidenceKind
  storagePath: string
  createdAt?: string
  deletedAt?: string
  submitted: boolean
  fileNameForDisplay?: string
}

export interface BusinessVerificationSubmissionSnapshot {
  id: string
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
  submittedAt: string
}

export interface BusinessVerificationContext {
  caseId: string
  status: BusinessVerificationStatus
  currentSubmissionId?: string
  decisionNote?: string
  business: {
    id: string
    name: string
    address: string
    contactName: string
    contactPhone: string
    category?: WorkplaceCategory
    description?: string
    latitude?: number
    longitude?: number
    facebookUrl?: string
    websiteUrl?: string
    marketplaceStatus?: WorkplaceMarketplaceStatus
  }
  account: {
    email?: string
    phoneMasked?: string
    phoneVerified: boolean
  }
  latestSubmission?: BusinessVerificationSubmissionSnapshot
  evidence: BusinessVerificationEvidence[]
}

interface VerificationFileLike {
  type: string
  size: number
}

interface PreparedEvidenceRow {
  evidence_id: string
  storage_path: string
}

const verificationStatuses = new Set<BusinessVerificationStatus>([
  'draft',
  'pending',
  'needs_info',
  'verified',
  'under_review',
  'revoked',
  'rejected',
])

const evidenceKinds = new Set<VerificationEvidenceKind>([
  'business_registration',
  'hiring_authority',
  'location',
  'identity',
  'other',
])

const organizationTypes = new Set<BusinessOrganizationType>([
  'company',
  'household_business',
  'other',
])

const representativeRelationships = new Set<BusinessRepresentativeRelationship>([
  'owner',
  'legal_representative',
  'authorized_manager',
])

const authorityProofMethods = new Set<AuthorityProofMethod>([
  'registered_owner',
  'official_contact_confirmation',
  'business_domain_email',
  'written_authorization',
  'other',
])

const workplaceCategories = new Set<WorkplaceCategory>([
  'cafe',
  'restaurant',
  'retail',
  'event',
  'hospitality',
  'other',
])

const workplaceMarketplaceStatuses = new Set<WorkplaceMarketplaceStatus>(['active', 'pending_review', 'restricted'])

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

export function buildPrepareEvidenceRpcArgs(
  businessId: string,
  kind: VerificationEvidenceKind,
  extension: 'pdf' | 'jpg' | 'png',
) {
  return {
    p_business_id: businessId,
    p_kind: kind,
    p_extension: extension,
  }
}

export function buildSubmitVerificationRpcArgs(
  businessId: string,
  values: BusinessVerificationFormValues,
) {
  return {
    p_business_id: businessId,
    p_legal_name: values.legalName.trim(),
    p_organization_type: values.organizationType,
    p_registration_id: values.registrationId.trim(),
    p_operating_address: values.operatingAddress.trim(),
    p_google_maps_url: values.googleMapsUrl.trim(),
    p_website_url: values.websiteUrl.trim(),
    p_facebook_url: values.facebookUrl.trim(),
    p_representative_relationship: values.representativeRelationship,
    p_authority_proof_methods: values.authorityProofMethods,
    p_explanation: values.explanation.trim(),
    p_evidence_ids: values.evidenceIds,
  }
}

export function getVerificationFileExtension(file: VerificationFileLike): 'pdf' | 'jpg' | 'png' {
  if (file.size > MAX_EVIDENCE_FILE_SIZE) {
    throw new Error('VERIFICATION_EVIDENCE_FILE_TOO_LARGE')
  }

  if (file.type === 'application/pdf') return 'pdf'
  if (file.type === 'image/jpeg') return 'jpg'
  if (file.type === 'image/png') return 'png'
  throw new Error('VERIFICATION_EVIDENCE_FILE_INVALID')
}

export function mapBusinessVerificationContext(data: unknown): BusinessVerificationContext | null {
  if (data == null) return null
  const row = asRecord(data)
  if (!row) throw new Error('VERIFICATION_CONTEXT_INVALID')

  const status = asString(row.status)
  const caseId = asString(row.case_id)
  const businessId = asString(row.business_id)
  const businessName = asString(row.business_name)
  const businessAddress = asString(row.business_address)

  if (!status || !verificationStatuses.has(status as BusinessVerificationStatus)) {
    throw new Error('VERIFICATION_CONTEXT_INVALID')
  }
  if (!caseId || !businessId || !businessName || !businessAddress) {
    throw new Error('VERIFICATION_CONTEXT_INVALID')
  }

  const submissionRow = asRecord(row.latest_submission)
  let latestSubmission: BusinessVerificationSubmissionSnapshot | undefined
  if (submissionRow) {
    const organizationType = asString(submissionRow.organization_type)
    const representativeRelationship = asString(submissionRow.representative_relationship)
    const methods = asStringArray(submissionRow.authority_proof_methods)
      .filter((method): method is AuthorityProofMethod => authorityProofMethods.has(method as AuthorityProofMethod))
    const id = asString(submissionRow.id)
    const legalName = asString(submissionRow.legal_name)
    const operatingAddress = asString(submissionRow.operating_address)
    const submittedAt = asString(submissionRow.submitted_at)

    if (
      id
      && legalName
      && operatingAddress
      && submittedAt
      && organizationType
      && organizationTypes.has(organizationType as BusinessOrganizationType)
      && representativeRelationship
      && representativeRelationships.has(representativeRelationship as BusinessRepresentativeRelationship)
    ) {
      latestSubmission = {
        id,
        legalName,
        organizationType: organizationType as BusinessOrganizationType,
        registrationId: asString(submissionRow.registration_id) ?? '',
        operatingAddress,
        googleMapsUrl: asString(submissionRow.google_maps_url) ?? '',
        websiteUrl: asString(submissionRow.website_url) ?? '',
        facebookUrl: asString(submissionRow.facebook_url) ?? '',
        representativeRelationship: representativeRelationship as BusinessRepresentativeRelationship,
        authorityProofMethods: methods,
        explanation: asString(submissionRow.explanation) ?? '',
        submittedAt,
      }
    }
  }

  const evidence = Array.isArray(row.evidence)
    ? row.evidence.flatMap((item): BusinessVerificationEvidence[] => {
        const evidenceRow = asRecord(item)
        if (!evidenceRow) return []
        const id = asString(evidenceRow.id)
        const kind = asString(evidenceRow.kind)
        const storagePath = asString(evidenceRow.storage_path)
        if (!id || !kind || !evidenceKinds.has(kind as VerificationEvidenceKind) || !storagePath) return []

        const createdAt = asString(evidenceRow.created_at)
        const deletedAt = asString(evidenceRow.deleted_at)

        return [{
          id,
          kind: kind as VerificationEvidenceKind,
          storagePath,
          ...(createdAt ? { createdAt } : {}),
          ...(deletedAt ? { deletedAt } : {}),
          submitted: evidenceRow.submitted === true,
        }]
      })
    : []

  const businessCategory = asString(row.business_category)
  const businessMarketplaceStatus = asString(row.business_marketplace_status)

  return {
    caseId,
    status: status as BusinessVerificationStatus,
    currentSubmissionId: asString(row.current_submission_id),
    decisionNote: asString(row.decision_note),
    business: {
      id: businessId,
      name: businessName,
      address: businessAddress,
      contactName: asString(row.contact_name) ?? '',
      contactPhone: asString(row.contact_phone) ?? '',
      ...(businessCategory && workplaceCategories.has(businessCategory as WorkplaceCategory)
        ? { category: businessCategory as WorkplaceCategory }
        : {}),
      ...(asString(row.business_description) ? { description: asString(row.business_description) } : {}),
      ...(asNumber(row.business_latitude) !== undefined ? { latitude: asNumber(row.business_latitude) } : {}),
      ...(asNumber(row.business_longitude) !== undefined ? { longitude: asNumber(row.business_longitude) } : {}),
      ...(asString(row.business_facebook_url) ? { facebookUrl: asString(row.business_facebook_url) } : {}),
      ...(asString(row.business_website_url) ? { websiteUrl: asString(row.business_website_url) } : {}),
      ...(businessMarketplaceStatus && workplaceMarketplaceStatuses.has(businessMarketplaceStatus as WorkplaceMarketplaceStatus)
        ? { marketplaceStatus: businessMarketplaceStatus as WorkplaceMarketplaceStatus }
        : {}),
    },
    account: {
      email: asString(row.account_email),
      phoneMasked: asString(row.account_phone_masked),
      phoneVerified: row.account_phone_verified === true,
    },
    latestSubmission,
    evidence,
  }
}

export function buildBusinessVerificationInitialValues(
  context: BusinessVerificationContext,
): BusinessVerificationFormValues {
  const activeEvidenceIds = context.evidence.filter((item) => !item.deletedAt).map((item) => item.id)
  const previous = context.latestSubmission

  if (previous) {
    return {
      legalName: previous.legalName,
      organizationType: previous.organizationType,
      registrationId: previous.registrationId,
      operatingAddress: previous.operatingAddress,
      googleMapsUrl: previous.googleMapsUrl,
      websiteUrl: previous.websiteUrl,
      facebookUrl: previous.facebookUrl,
      representativeRelationship: previous.representativeRelationship,
      authorityProofMethods: [...previous.authorityProofMethods],
      explanation: previous.explanation,
      evidenceIds: activeEvidenceIds,
    }
  }

  const hasCoordinates = context.business.latitude !== undefined && context.business.longitude !== undefined

  return {
    legalName: context.business.name,
    organizationType: 'other',
    registrationId: '',
    operatingAddress: context.business.address,
    googleMapsUrl: buildGoogleMapsExternalUrl({
      address: context.business.address,
      latitude: hasCoordinates ? context.business.latitude! : null,
      longitude: hasCoordinates ? context.business.longitude! : null,
    }),
    websiteUrl: context.business.websiteUrl ?? '',
    facebookUrl: context.business.facebookUrl ?? '',
    representativeRelationship: 'owner',
    authorityProofMethods: [],
    explanation: '',
    evidenceIds: activeEvidenceIds,
  }
}

export function resolveEnsuredBusinessVerificationContext(
  caseId: string,
  context: BusinessVerificationContext | null,
): BusinessVerificationContext {
  if (!context || context.caseId !== caseId) {
    throw new Error('VERIFICATION_CONTEXT_NOT_READY')
  }
  return context
}

export async function ensureBusinessVerificationCase(businessId: string): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc('get_or_create_business_verification_case', {
    p_business_id: businessId,
  })
  if (error) throw new Error(error.message)
  if (typeof data !== 'string') throw new Error('VERIFICATION_CASE_CREATE_FAILED')
  return data
}

export async function fetchBusinessVerificationContext(
  businessId: string,
): Promise<BusinessVerificationContext | null> {
  const { data, error } = await getSupabaseClient().rpc('get_business_verification_context', {
    p_business_id: businessId,
  })
  if (error) throw new Error(error.message)
  return mapBusinessVerificationContext(data)
}

export async function ensureAndFetchBusinessVerificationContext(
  businessId: string,
): Promise<BusinessVerificationContext> {
  const caseId = await ensureBusinessVerificationCase(businessId)
  const context = await fetchBusinessVerificationContext(businessId)
  return resolveEnsuredBusinessVerificationContext(caseId, context)
}

export async function uploadBusinessVerificationEvidence({
  businessId,
  kind,
  file,
}: {
  businessId: string
  kind: VerificationEvidenceKind
  file: File
}): Promise<BusinessVerificationEvidence> {
  const extension = getVerificationFileExtension(file)
  const { data, error } = await getSupabaseClient().rpc(
    'prepare_business_verification_evidence',
    buildPrepareEvidenceRpcArgs(businessId, kind, extension),
  )
  if (error) throw new Error(error.message)

  const prepared = Array.isArray(data) ? data[0] as PreparedEvidenceRow | undefined : undefined
  if (!prepared?.evidence_id || !prepared.storage_path) {
    throw new Error('VERIFICATION_EVIDENCE_PREPARE_FAILED')
  }

  const storage = getSupabaseClient().storage.from(VERIFICATION_BUCKET)
  const uploadResult = await storage.upload(prepared.storage_path, file, {
    contentType: file.type,
    upsert: false,
  })
  if (uploadResult.error) throw new Error(uploadResult.error.message)

  return {
    id: prepared.evidence_id,
    kind,
    storagePath: prepared.storage_path,
    submitted: false,
    fileNameForDisplay: file.name,
  }
}

export async function removeUnsubmittedBusinessVerificationEvidence(
  evidence: Pick<BusinessVerificationEvidence, 'id' | 'storagePath'>,
): Promise<void> {
  const storage = getSupabaseClient().storage.from(VERIFICATION_BUCKET)
  const removeResult = await storage.remove([evidence.storagePath])
  if (removeResult.error) throw new Error(removeResult.error.message)

  const { error } = await getSupabaseClient().rpc('mark_business_verification_evidence_deleted', {
    p_evidence_id: evidence.id,
  })
  if (error) throw new Error(error.message)
}

export async function createBusinessVerificationEvidencePreview(
  evidence: Pick<BusinessVerificationEvidence, 'storagePath'>,
): Promise<string> {
  const { data, error } = await getSupabaseClient()
    .storage
    .from(VERIFICATION_BUCKET)
    .createSignedUrl(evidence.storagePath, 60)
  if (error) throw new Error(error.message)
  if (!data?.signedUrl) throw new Error('VERIFICATION_EVIDENCE_PREVIEW_FAILED')
  return data.signedUrl
}

export function getBusinessVerificationErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)

  if (message.includes('VERIFICATION_EVIDENCE_FILE_TOO_LARGE')) return 'Mỗi file tối đa 10 MB.'
  if (message.includes('VERIFICATION_EVIDENCE_FILE_INVALID')) return 'Chỉ dùng file PDF, JPG hoặc PNG.'
  if (message.includes('BUSINESS_OWNER_REQUIRED')) return 'Chỉ Chủ nơi làm việc mới có thể quản lý phần xác minh.'
  if (message.includes('PHONE_VERIFICATION_REQUIRED')) return 'Xác thực số điện thoại trước khi tiếp tục.'
  if (message.includes('VERIFICATION_CASE_NOT_EDITABLE')) return 'Hồ sơ đang được kiểm tra nên chưa thể chỉnh sửa lúc này.'
  if (message.includes('VERIFICATION_IDENTITY_NOT_REQUESTED')) return 'Chỉ gửi giấy tờ danh tính khi ShiftHuế yêu cầu bổ sung.'
  if (message.includes('EVIDENCE_ALREADY_SUBMITTED')) return 'File này đã nằm trong hồ sơ đã gửi nên không thể bỏ.'
  if (message.includes('VERIFICATION_EVIDENCE_INVALID')) return 'Có file chưa sẵn sàng để gửi. Hãy kiểm tra lại.'
  if (message.includes('MEDIA_UPLOAD_RATE_LIMIT')) return 'Bạn vừa tải nhiều file liên tiếp. Hãy chờ một chút rồi thử lại.'
  if (message.includes('VERIFICATION_CONTEXT_NOT_READY')) return 'Chưa tải được phần xác minh. Vui lòng thử lại.'
  if (message.includes('VERIFICATION_LEGAL_NAME_REQUIRED')) return 'Nhập tên đầy đủ của nơi làm việc.'
  if (message.includes('VERIFICATION_ADDRESS_REQUIRED')) return 'Nhập địa chỉ nơi người làm sẽ đến làm.'
  if (message.includes('VERIFICATION_AUTHORITY_PROOF_REQUIRED')) return 'Chọn ít nhất một cách để ShiftHuế xác nhận quyền tuyển người.'

  return 'Chưa thể xử lý lúc này. Vui lòng thử lại.'
}

export async function submitBusinessVerification(
  businessId: string,
  values: BusinessVerificationFormValues,
): Promise<string> {
  const validationError = validateBusinessVerificationForm(values)
  if (validationError) throw new Error(validationError)

  const { data, error } = await getSupabaseClient().rpc(
    'submit_business_verification',
    buildSubmitVerificationRpcArgs(businessId, values),
  )
  if (error) throw new Error(error.message)
  if (typeof data !== 'string') throw new Error('VERIFICATION_SUBMIT_FAILED')
  return data
}
