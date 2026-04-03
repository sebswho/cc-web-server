import * as React from 'react'
import type { LocalJSXCommandContext } from '../../commands.js'
import type { LocalJSXCommandOnDone } from '../../types/command.js'
import { openBrowser } from '../../utils/browser.js'
import { logError } from '../../utils/log.js'
import { getOAuthFeatureRemovedMessage } from '../../utils/oauthHardDelete.js'

const MAX_UPGRADE_URL = 'https://claude.ai/upgrade/max'

export async function call(
  onDone: LocalJSXCommandOnDone,
  _context: LocalJSXCommandContext,
): Promise<React.ReactNode | null> {
  try {
    await openBrowser(MAX_UPGRADE_URL)
    onDone(
      `Opened ${MAX_UPGRADE_URL}. ${getOAuthFeatureRemovedMessage(
        'Anthropic account switching',
      )}`,
    )
  } catch (error) {
    logError(error as Error)
    onDone(`Failed to open browser. Please visit ${MAX_UPGRADE_URL} manually.`)
  }

  return null
}
