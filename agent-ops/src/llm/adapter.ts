import type { LLMConfig } from './config'

export type MessageRole = 'user' | 'assistant' | 'system'

export interface MessageInput {
  role: MessageRole
  content: string
}

export interface CreateMessageInput {
  messages: MessageInput[]
  maxTokens: number
  stream?: boolean
}

export interface MessageResponse {
  id: string
  type?: string
  role?: string
  content?: unknown
}

export type AdapterFetcher = (request: Request) => Promise<Response>

export class LLMAdapterError extends Error {
  readonly code: string
  readonly status?: number

  constructor(code: string, message: string, opts?: { status?: number; cause?: unknown }) {
    super(message)
    this.name = 'LLMAdapterError'
    this.code = code
    this.status = opts?.status
    if (opts?.cause !== undefined) {
      ;(this as Error & { cause?: unknown }).cause = opts.cause
    }
  }
}

function mapErrorCode(status: number): string {
  if (status === 401 || status === 403) {
    return 'LLM_AUTH_ERROR'
  }
  if (status === 408 || status === 504) {
    return 'LLM_TIMEOUT'
  }
  if (status === 429) {
    return 'LLM_RATE_LIMIT'
  }
  if (status >= 500) {
    return 'LLM_UPSTREAM_ERROR'
  }
  return 'LLM_REQUEST_ERROR'
}

async function extractErrorMessage(response: Response): Promise<string> {
  try {
    const text = await response.text()
    if (!text) {
      return response.statusText || 'request failed'
    }

    const parsed = JSON.parse(text) as
      | { error?: { message?: string }; message?: string }
      | undefined

    return (
      parsed?.error?.message ??
      parsed?.message ??
      response.statusText ??
      'request failed'
    )
  } catch {
    return response.statusText || 'request failed'
  }
}

export class AnthropicMessagesAdapter {
  private readonly config: LLMConfig
  private readonly fetcher: AdapterFetcher

  constructor(config: LLMConfig, fetcher: AdapterFetcher = request => fetch(request)) {
    this.config = config
    this.fetcher = fetcher
  }

  async createMessage(input: CreateMessageInput): Promise<MessageResponse> {
    const endpoint = `${this.config.baseUrl.replace(/\/+$/, '')}/v1/messages`
    const controller = new AbortController()
    let timeoutId: ReturnType<typeof setTimeout> | undefined

    const request = new Request(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.config.apiToken}`,
        'anthropic-version': '2023-06-01',
        ...this.config.extraHeaders,
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: input.messages,
        max_tokens: input.maxTokens,
        stream: input.stream ?? false,
      }),
      signal: controller.signal,
    })

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort()
        reject(
          new LLMAdapterError(
            'LLM_TIMEOUT',
            `request timed out after ${this.config.timeoutMs}ms`,
          ),
        )
      }, this.config.timeoutMs)
    })

    try {
      const response = await Promise.race([this.fetcher(request), timeoutPromise])

      if (!response.ok) {
        const message = await extractErrorMessage(response)
        throw new LLMAdapterError(mapErrorCode(response.status), message, {
          status: response.status,
        })
      }

      return (await response.json()) as MessageResponse
    } catch (error) {
      if (error instanceof LLMAdapterError) {
        throw error
      }
      if (
        error &&
        typeof error === 'object' &&
        'name' in error &&
        (error as { name?: string }).name === 'AbortError'
      ) {
        throw new LLMAdapterError('LLM_TIMEOUT', 'request was aborted')
      }
      throw new LLMAdapterError('LLM_NETWORK_ERROR', 'network error', {
        cause: error,
      })
    } finally {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId)
      }
    }
  }
}
