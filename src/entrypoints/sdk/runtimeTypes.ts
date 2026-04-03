/**
 * Placeholder SDK runtime types module.
 *
 * The original project generates and maintains richer SDK runtime typings.
 * This local snapshot keeps lightweight aliases so runtime imports resolve.
 */

export type AnyZodRawShape = Record<string, unknown>

export type InferShape<T> = T extends Record<string, unknown>
  ? { [K in keyof T]: unknown }
  : Record<string, unknown>

export type SdkMcpToolDefinition<Schema extends AnyZodRawShape = AnyZodRawShape> = {
  name: string
  description: string
  inputSchema: Schema
  handler: (args: InferShape<Schema>, extra: unknown) => Promise<unknown>
  annotations?: unknown
  searchHint?: string
  alwaysLoad?: boolean
}

export type McpSdkServerConfigWithInstance = {
  type: 'sdk'
  name?: string
  version?: string
  instance?: unknown
}

export type InternalOptions = Record<string, unknown>
export type Options = Record<string, unknown>
export type SDKSessionOptions = Record<string, unknown>
export type ListSessionsOptions = Record<string, unknown>
export type GetSessionInfoOptions = Record<string, unknown>
export type GetSessionMessagesOptions = Record<string, unknown>
export type SessionMutationOptions = Record<string, unknown>
export type ForkSessionOptions = Record<string, unknown>

export type ForkSessionResult = {
  sessionId: string
}

export type SessionMessage = Record<string, unknown>

export type Query = AsyncIterable<Record<string, unknown>>
export type InternalQuery = AsyncIterable<Record<string, unknown>>

export type SDKSession = {
  id?: string
}

export {}
