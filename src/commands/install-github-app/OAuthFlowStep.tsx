import React, { useEffect } from 'react'
import { Box, Text } from '../../ink.js'
import { getOAuthFeatureRemovedMessage } from '../../utils/oauthHardDelete.js'

interface OAuthFlowStepProps {
  onSuccess: (token: string) => void
  onCancel: () => void
}

export function OAuthFlowStep({
  onCancel,
}: OAuthFlowStepProps): React.ReactNode {
  const message = getOAuthFeatureRemovedMessage(
    'GitHub App token generation with Anthropic OAuth',
  )

  useEffect(() => {
    onCancel()
  }, [onCancel])

  return (
    <Box flexDirection="column" gap={1}>
      <Text color="warning">{message}</Text>
      <Text dimColor>
        Use an existing gateway/API credential instead of creating an OAuth token.
      </Text>
    </Box>
  )
}
