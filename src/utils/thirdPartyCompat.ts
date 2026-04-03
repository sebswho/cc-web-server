export interface ThirdPartyCompatConfig {
  enabled: boolean
  oauthCommandsBlocked: boolean
  migrationWarnings: string[]
  mode: 'phase-1' | 'phase-2'
}

type EnvInput = Record<string, string | undefined>

const LEGACY_ENV_VARS = [
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_BASE_URL',
  'ANTHROPIC_MODEL',
  'CLAUDE_CODE_OAUTH_REFRESH_TOKEN',
  'CLAUDE_CODE_OAUTH_SCOPES',
]

function isTruthy(value: string | undefined): boolean {
  if (!value) {
    return false
  }

  const normalized = value.trim().toLowerCase()
  return normalized === '1' || normalized === 'true' || normalized === 'yes'
}

function hasLegacyAuthEnv(env: EnvInput): boolean {
  return LEGACY_ENV_VARS.some(key => {
    const value = env[key]
    return typeof value === 'string' && value.trim().length > 0
  })
}

export function getThirdPartyCompatConfig(
  env: EnvInput = process.env,
): ThirdPartyCompatConfig {
  const mode = isTruthy(env.LLM_OAUTH_HARD_DELETE)
    ? 'phase-2'
    : 'phase-1'

  const enabled = !isTruthy(env.LLM_THIRD_PARTY_COMPAT_DISABLED)
  const migrationWarnings: string[] = []

  if (hasLegacyAuthEnv(env)) {
    migrationWarnings.push(
      'Legacy Anthropic OAuth/API-key env vars are deprecated. Use LLM_BASE_URL, LLM_API_TOKEN, and LLM_MODEL.',
    )
  }

  return {
    enabled,
    oauthCommandsBlocked: enabled,
    migrationWarnings,
    mode,
  }
}

export function isOAuthCommandBlocked(config: ThirdPartyCompatConfig): boolean {
  return config.enabled && config.oauthCommandsBlocked
}
