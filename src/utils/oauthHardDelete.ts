export const OAUTH_HARD_DELETE_PREFIX =
  'Anthropic OAuth has been hard-deleted from this build.'
export const OAUTH_PROVIDER_GUIDANCE =
  'Configure LLM_BASE_URL, LLM_API_TOKEN, and LLM_MODEL instead.'

export function getOAuthCommandRemovedMessage(command: string): string {
  return `${OAUTH_HARD_DELETE_PREFIX} Command "${command}" is no longer available. ${OAUTH_PROVIDER_GUIDANCE}`
}

export function getOAuthFeatureRemovedMessage(feature: string): string {
  return `${feature} requires Anthropic OAuth, which has been hard-deleted from this build. ${OAUTH_PROVIDER_GUIDANCE}`
}

export function getOAuthAuthenticationRemovedMessage(): string {
  return `${OAUTH_HARD_DELETE_PREFIX} Authentication must use provider-compatible credentials. ${OAUTH_PROVIDER_GUIDANCE}`
}

export function getOAuthSessionExpiredMessage(feature: string): string {
  return `${feature} cannot continue because Anthropic OAuth has been hard-deleted from this build. ${OAUTH_PROVIDER_GUIDANCE}`
}

export function getOAuthSubscriptionUnavailableMessage(
  subscriptionType: string,
): string {
  return `Claude ${subscriptionType} subscription activation requires Anthropic OAuth, which has been hard-deleted from this build. ${OAUTH_PROVIDER_GUIDANCE}`
}

export function writeOAuthCommandRemoved(
  command: string,
  output: Pick<NodeJS.WriteStream, 'write'> = process.stderr,
): void {
  output.write(`${getOAuthCommandRemovedMessage(command)}\n`)
}
