import * as React from 'react'
import { useEffect } from 'react'
import type { LocalJSXCommandContext } from '../../commands.js'
import { Text } from '../../ink.js'
import type { LocalJSXCommandOnDone } from '../../types/command.js'
import { getOAuthCommandRemovedMessage } from '../../utils/oauthHardDelete.js'

type LoginProps = {
  onDone: (success: boolean, mainLoopModel: string) => void
  startingMessage?: string
}

const REMOVED_MESSAGE = getOAuthCommandRemovedMessage('/login')

export async function call(
  onDone: LocalJSXCommandOnDone,
  _context: LocalJSXCommandContext,
): Promise<React.ReactNode> {
  setTimeout(onDone, 0, REMOVED_MESSAGE)
  return (
    <Text color="warning">
      {REMOVED_MESSAGE}
    </Text>
  )
}

export function Login({ onDone, startingMessage }: LoginProps): React.ReactNode {
  useEffect(() => {
    onDone(false, 'oauth-removed')
  }, [onDone])

  return (
    <>
      {startingMessage ? <Text dimColor>{startingMessage}</Text> : null}
      <Text color="warning">{REMOVED_MESSAGE}</Text>
    </>
  )
}
