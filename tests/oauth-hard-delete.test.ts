import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'bun:test'
import {
  getOAuthAuthenticationRemovedMessage,
  getOAuthCommandRemovedMessage,
  getOAuthFeatureRemovedMessage,
  getOAuthSessionExpiredMessage,
} from '../src/utils/oauthHardDelete'

const USER_VISIBLE_HARD_DELETE_FILES = [
  'src/services/api/errors.ts',
  'src/services/api/sessionIngress.ts',
  'src/utils/teleport.tsx',
  'src/utils/teleport/api.ts',
  'src/utils/teleport/environments.ts',
  'src/tools/RemoteTriggerTool/RemoteTriggerTool.ts',
  'src/hooks/useVoice.ts',
  'src/hooks/notifs/useCanSwitchToExistingSubscription.tsx',
  'src/services/mcp/channelNotification.ts',
  'src/services/mcp/useManageMCPConnections.ts',
  'src/bridge/types.ts',
  'src/bridge/bridgeEnabled.ts',
  'src/tools/ConfigTool/ConfigTool.ts',
  'src/tasks/RemoteAgentTask/RemoteAgentTask.tsx',
  'src/components/ResumeTask.tsx',
  'src/main.tsx',
  'src/utils/auth.ts',
] as const

const LEGACY_LOGIN_GUIDANCE_PATTERNS = [
  /Please run \/login/,
  /run \/login/,
  /claude auth login/,
  /\/login to activate/,
  /\/login and sign in/,
  /\/logout and \/login/,
  /Please use `\/login`/,
]

describe('OAuth hard-delete messaging', () => {
  it('explains that deprecated auth commands were removed', () => {
    expect(getOAuthCommandRemovedMessage('auth login')).toContain(
      'hard-deleted',
    )
    expect(getOAuthCommandRemovedMessage('auth login')).toContain(
      'LLM_BASE_URL',
    )
  })

  it('explains how unsupported OAuth-only features should fail', () => {
    expect(getOAuthFeatureRemovedMessage('Voice mode')).toContain(
      'Voice mode requires Anthropic OAuth',
    )
    expect(getOAuthFeatureRemovedMessage('Voice mode')).toContain(
      'LLM_API_TOKEN',
    )
  })

  it('provides hard-delete auth guidance without re-login instructions', () => {
    expect(getOAuthAuthenticationRemovedMessage()).toContain('hard-deleted')
    expect(getOAuthAuthenticationRemovedMessage()).toContain('LLM_BASE_URL')
    expect(getOAuthAuthenticationRemovedMessage()).not.toContain('/login')
    expect(getOAuthSessionExpiredMessage('Teleport web sessions')).toContain(
      'Teleport web sessions',
    )
    expect(getOAuthSessionExpiredMessage('Teleport web sessions')).toContain(
      'hard-deleted',
    )
    expect(getOAuthSessionExpiredMessage('Teleport web sessions')).not.toContain(
      '/login',
    )
  })

  it('removes legacy OAuth login guidance from user-visible hard-delete surfaces', () => {
    for (const relativePath of USER_VISIBLE_HARD_DELETE_FILES) {
      const source = readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf8')
      for (const pattern of LEGACY_LOGIN_GUIDANCE_PATTERNS) {
        expect(source).not.toMatch(pattern)
      }
    }
  })
})
