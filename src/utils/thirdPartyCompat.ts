export interface ThirdPartyCompatConfig {
  enabled: true
  oauthCommandsBlocked: true
  legacyEnvKeysIgnored: string[]
  mode: 'phase-2'
}

type EnvInput = Record<string, string | undefined>

const LEGACY_ENV_VARS = [
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_BASE_URL',
  'ANTHROPIC_MODEL',
  'CLAUDE_CODE_OAUTH_REFRESH_TOKEN',
  'CLAUDE_CODE_OAUTH_SCOPES',
]

function getIgnoredLegacyEnvKeys(env: EnvInput): string[] {
  return LEGACY_ENV_VARS.filter(key => {
    const value = env[key]
    return typeof value === 'string' && value.trim().length > 0
  })
}

export function getThirdPartyCompatConfig(
  env: EnvInput = process.env,
): ThirdPartyCompatConfig {
  return {
    enabled: true,
    oauthCommandsBlocked: true,
    legacyEnvKeysIgnored: getIgnoredLegacyEnvKeys(env),
    mode: 'phase-2',
  }
}

export function isOAuthCommandBlocked(config: ThirdPartyCompatConfig): boolean {
  return config.oauthCommandsBlocked
}
