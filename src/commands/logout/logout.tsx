import * as React from 'react'
import { Text } from '../../ink.js'
import type { LocalJSXCommandOnDone } from '../../types/command.js'
import { getOAuthCommandRemovedMessage } from '../../utils/oauthHardDelete.js'

const REMOVED_MESSAGE = getOAuthCommandRemovedMessage('/logout')

export async function performLogout(_: {
  clearOnboarding?: boolean
} = {}): Promise<void> {}

export async function clearAuthRelatedCaches(): Promise<void> {}

export async function call(
  onDone: LocalJSXCommandOnDone,
): Promise<React.ReactNode> {
  setTimeout(onDone, 0, REMOVED_MESSAGE)
  return <Text color="warning">{REMOVED_MESSAGE}</Text>
}
