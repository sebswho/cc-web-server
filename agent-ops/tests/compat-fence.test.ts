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
  })

  it('recognizes legacy anthropic vars for migration warnings only', () => {
    const cfg = getThirdPartyCompatConfig({
      ANTHROPIC_API_KEY: 'legacy-key',
      ANTHROPIC_BASE_URL: 'https://legacy.example.com',
    })

    expect(cfg.migrationWarnings.length).toBeGreaterThan(0)
    expect(cfg.migrationWarnings.join('\n')).toContain('deprecated')
  })

  it('switches to phase-2 hard-delete mode when enabled', () => {
    const cfg = getThirdPartyCompatConfig({
      LLM_OAUTH_HARD_DELETE: '1',
    })

    expect(cfg.mode).toBe('phase-2')
    expect(isOAuthCommandBlocked(cfg)).toBeTrue()
  })
})
