export function isUnverifiedWorkplaceAckRequired(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  return message.includes('UNVERIFIED_WORKPLACE_ACK_REQUIRED')
}
