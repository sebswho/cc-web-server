/**
 * Connector text blocks are an internal streaming/content variant that can be
 * emitted behind feature gates. This lightweight local type keeps the
 * codebase buildable when the upstream generated type module is unavailable.
 */

export type ConnectorTextBlock = {
  type: 'connector_text'
  connector_text: string
  signature?: string
}

export type ConnectorTextDelta =
  | {
      type: 'connector_text_delta'
      connector_text: string
    }
  | {
      type: 'signature_delta'
      signature: string
    }

export function isConnectorTextBlock(
  value: unknown,
): value is ConnectorTextBlock {
  if (!value || typeof value !== 'object') return false
  const maybe = value as Partial<ConnectorTextBlock>
  return (
    maybe.type === 'connector_text' &&
    typeof maybe.connector_text === 'string'
  )
}
