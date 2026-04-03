import { describe, expect, it } from 'bun:test'
import { AnthropicMessagesAdapter, LLMAdapterError } from '../src/llm/adapter'
import { loadLLMConfig } from '../src/llm/config'

describe('LLM config loader', () => {
  it('loads provider-agnostic env vars', () => {
    const { config, warnings } = loadLLMConfig({
      LLM_BASE_URL: 'https://llm-gateway.example.com',
      LLM_API_TOKEN: 'tok-123',
      LLM_MODEL: 'claude-sonnet-4-6',
      LLM_REQUEST_TIMEOUT_MS: '25000',
      LLM_EXTRA_HEADERS_JSON: '{"x-tenant":"t-1"}',
    })

    expect(config.baseUrl).toBe('https://llm-gateway.example.com')
    expect(config.apiToken).toBe('tok-123')
    expect(config.model).toBe('claude-sonnet-4-6')
    expect(config.timeoutMs).toBe(25000)
    expect(config.extraHeaders['x-tenant']).toBe('t-1')
    expect(warnings).toHaveLength(0)
  })

  it('falls back to legacy anthropic env vars with warnings', () => {
    const { config, warnings } = loadLLMConfig({
      ANTHROPIC_BASE_URL: 'https://legacy-gateway.example.com',
      ANTHROPIC_API_KEY: 'legacy-key',
      ANTHROPIC_MODEL: 'legacy-model',
    })

    expect(config.baseUrl).toBe('https://legacy-gateway.example.com')
    expect(config.apiToken).toBe('legacy-key')
    expect(config.model).toBe('legacy-model')
    expect(warnings.length).toBeGreaterThan(0)
    expect(warnings.join('\n')).toContain('deprecated')
  })

  it('rejects invalid base url', () => {
    expect(() =>
      loadLLMConfig({
        LLM_BASE_URL: 'not-a-url',
        LLM_API_TOKEN: 'tok-123',
        LLM_MODEL: 'model',
      }),
    ).toThrow('LLM_BASE_URL')
  })

  it('rejects invalid headers json', () => {
    expect(() =>
      loadLLMConfig({
        LLM_BASE_URL: 'https://example.com',
        LLM_API_TOKEN: 'tok-123',
        LLM_MODEL: 'model',
        LLM_EXTRA_HEADERS_JSON: '{bad json',
      }),
    ).toThrow('LLM_EXTRA_HEADERS_JSON')
  })
})

describe('Anthropic messages adapter', () => {
  it('builds request with compatible headers and endpoint', async () => {
    let observedRequest: Request | null = null

    const adapter = new AnthropicMessagesAdapter(
      {
        baseUrl: 'https://gateway.example.com',
        apiToken: 'tok-123',
        model: 'claude-sonnet-4-6',
        timeoutMs: 1000,
        extraHeaders: {
          'x-tenant': 'tenant-1',
        },
      },
      async input => {
        observedRequest = new Request(input)
        return new Response(
          JSON.stringify({
            id: 'msg_1',
            type: 'message',
            role: 'assistant',
            content: [{ type: 'text', text: 'ok' }],
          }),
          {
            status: 200,
            headers: {
              'content-type': 'application/json',
            },
          },
        )
      },
    )

    const out = await adapter.createMessage({
      messages: [{ role: 'user', content: 'hello' }],
      maxTokens: 16,
    })

    expect(out.id).toBe('msg_1')
    expect(observedRequest).not.toBeNull()
    expect(observedRequest?.url).toBe('https://gateway.example.com/v1/messages')
    expect(observedRequest?.headers.get('authorization')).toBe('Bearer tok-123')
    expect(observedRequest?.headers.get('anthropic-version')).toBe('2023-06-01')
    expect(observedRequest?.headers.get('x-tenant')).toBe('tenant-1')
  })

  it('maps auth errors to typed adapter errors', async () => {
    const adapter = new AnthropicMessagesAdapter(
      {
        baseUrl: 'https://gateway.example.com',
        apiToken: 'tok-123',
        model: 'claude-sonnet-4-6',
        timeoutMs: 1000,
        extraHeaders: {},
      },
      async () =>
        new Response(JSON.stringify({ error: { message: 'unauthorized' } }), {
          status: 401,
          headers: {
            'content-type': 'application/json',
          },
        }),
    )

    await expect(
      adapter.createMessage({
        messages: [{ role: 'user', content: 'hello' }],
        maxTokens: 16,
      }),
    ).rejects.toBeInstanceOf(LLMAdapterError)

    await expect(
      adapter.createMessage({
        messages: [{ role: 'user', content: 'hello' }],
        maxTokens: 16,
      }),
    ).rejects.toMatchObject({ code: 'LLM_AUTH_ERROR' })
  })

  it('timeouts hanging requests', async () => {
    const adapter = new AnthropicMessagesAdapter(
      {
        baseUrl: 'https://gateway.example.com',
        apiToken: 'tok-123',
        model: 'claude-sonnet-4-6',
        timeoutMs: 10,
        extraHeaders: {},
      },
      async () => new Promise<Response>(() => {
        // Intentionally unresolved.
      }),
    )

    await expect(
      adapter.createMessage({
        messages: [{ role: 'user', content: 'hello' }],
        maxTokens: 16,
      }),
    ).rejects.toMatchObject({ code: 'LLM_TIMEOUT' })
  })
})
