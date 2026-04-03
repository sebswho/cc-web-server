import { getOAuthFeatureRemovedMessage } from '../../utils/oauthHardDelete.js'

const OAUTH_REMOVED_ERROR = getOAuthFeatureRemovedMessage(
  'Anthropic OAuth authentication',
)

export class OAuthService {
  async startOAuthFlow(): Promise<never> {
    throw new Error(OAUTH_REMOVED_ERROR)
  }

  handleManualAuthCodeInput(): void {}

  cleanup(): void {}
}
