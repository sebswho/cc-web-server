import { describe, expect, it } from 'bun:test'
import {
  getThirdPartyCompatConfig,
  isOAuthCommandBlocked,
} from '../../src/utils/thirdPartyCompat'

describe('OAuth compatibility fence', () => {
  it('blocks oauth commands in third-party compatible mode by default', () => {
    const cfg = getThirdPartyCompatConfig({})
    expect(cfg.enabled).toBeTrue()
    expect(isOAuthCommandBlocked(cfg)).toBeTrue()
    expect(cfg.mode).toBe('phase-2')
  })

  it('records legacy anthropic vars as ignored inputs in phase-2 mode', () => {
    const cfg = getThirdPartyCompatConfig({
      ANTHROPIC_API_KEY: 'legacy-key',
      ANTHROPIC_BASE_URL: 'https://legacy.example.com',
    })

    expect(cfg.legacyEnvKeysIgnored).toEqual([
      'ANTHROPIC_API_KEY',
      'ANTHROPIC_BASE_URL',
    ])
    expect(cfg.mode).toBe('phase-2')
  })

  it('stays in phase-2 even when old compat toggles try to opt out', () => {
    const cfg = getThirdPartyCompatConfig({
      LLM_OAUTH_HARD_DELETE: '0',
      LLM_THIRD_PARTY_COMPAT_DISABLED: '1',
    })

    expect(cfg.mode).toBe('phase-2')
    expect(cfg.enabled).toBeTrue()
    expect(isOAuthCommandBlocked(cfg)).toBeTrue()
  })
})
