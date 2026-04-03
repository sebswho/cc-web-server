import * as React from 'react'
import { useEffect } from 'react'
import { Box, Text } from '../ink.js'
import { getOAuthFeatureRemovedMessage } from '../utils/oauthHardDelete.js'

type Props = {
  onDone(): void
  startingMessage?: string
  mode?: 'login' | 'setup-token'
  forceLoginMethod?: 'claudeai' | 'console'
}

export function ConsoleOAuthFlow({
  onDone,
  startingMessage,
  mode = 'login',
}: Props): React.ReactNode {
  const message = getOAuthFeatureRemovedMessage(
    mode === 'setup-token' ? 'Setup-token' : 'Anthropic login',
  )

  useEffect(() => {
    onDone()
  }, [onDone])

  return (
    <Box flexDirection="column" gap={1}>
      {startingMessage ? <Text dimColor>{startingMessage}</Text> : null}
      <Text color="warning">{message}</Text>
    </Box>
  )
}
