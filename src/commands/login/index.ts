import type { Command } from '../../commands.js'
import { hasAnthropicApiKeyAuth } from '../../utils/auth.js'
import { isEnvTruthy } from '../../utils/envUtils.js'
import {
  getThirdPartyCompatConfig,
  isOAuthCommandBlocked,
} from '../../utils/thirdPartyCompat.js'

export default () =>
  (() => {
    const compat = getThirdPartyCompatConfig(process.env)
    const oauthBlocked = isOAuthCommandBlocked(compat)
    return {
    type: 'local-jsx',
    name: 'login',
    description: oauthBlocked
      ? 'Disabled in third-party compatible mode'
      : hasAnthropicApiKeyAuth()
        ? 'Switch Anthropic accounts'
        : 'Sign in with your Anthropic account',
    isEnabled: () =>
      !isEnvTruthy(process.env.DISABLE_LOGIN_COMMAND) && !oauthBlocked,
    load: () => import('./login.js'),
    } satisfies Command
  })()
