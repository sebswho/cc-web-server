export interface LLMConfig {
  baseUrl: string
  apiToken: string
  model: string
  timeoutMs: number
  extraHeaders: Record<string, string>
}

export interface LoadedLLMConfig {
  config: LLMConfig
  warnings: string[]
}

type EnvInput = Record<string, string | undefined>

const DEFAULT_TIMEOUT_MS = 30_000

function readString(raw: string | undefined): string | undefined {
  if (!raw) {
    return undefined
  }

  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

function normalizeBaseUrl(baseUrl: string, source: string): string {
  let parsed: URL
  try {
    parsed = new URL(baseUrl)
  } catch {
    throw new Error(`${source} must be a valid URL`)
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`${source} must use http:// or https://`)
  }

  return baseUrl.replace(/\/+$/, '')
}

function parseTimeout(raw: string | undefined): number {
  if (!raw) {
    return DEFAULT_TIMEOUT_MS
  }

  const timeout = Number.parseInt(raw, 10)
  if (!Number.isFinite(timeout) || timeout <= 0) {
    throw new Error('LLM_REQUEST_TIMEOUT_MS must be a positive integer')
  }

  return timeout
}

function parseExtraHeaders(raw: string | undefined): Record<string, string> {
  if (!raw) {
    return {}
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('LLM_EXTRA_HEADERS_JSON must be valid JSON')
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('LLM_EXTRA_HEADERS_JSON must be a JSON object')
  }

  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value === 'string') {
      out[key] = value
      continue
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      out[key] = String(value)
      continue
    }
    throw new Error(
      `LLM_EXTRA_HEADERS_JSON value for "${key}" must be string/number/boolean`,
    )
  }

  return out
}

function readWithLegacyFallback(
  env: EnvInput,
  primaryName: string,
  legacyName: string,
  warnings: string[],
): string | undefined {
  const primary = readString(env[primaryName])
  if (primary) {
    return primary
  }

  const legacy = readString(env[legacyName])
  if (!legacy) {
    return undefined
  }

  warnings.push(
    `${legacyName} is deprecated. Migrate to ${primaryName} (provider-agnostic naming).`,
  )
  return legacy
}

export function loadLLMConfig(env: EnvInput = process.env): LoadedLLMConfig {
  const warnings: string[] = []

  const baseUrl =
    readWithLegacyFallback(env, 'LLM_BASE_URL', 'ANTHROPIC_BASE_URL', warnings) ??
    readString(env.ANTHROPIC_BASE_URL)
  const apiToken =
    readWithLegacyFallback(env, 'LLM_API_TOKEN', 'ANTHROPIC_API_KEY', warnings) ??
    readString(env.ANTHROPIC_API_KEY)
  const model =
    readWithLegacyFallback(env, 'LLM_MODEL', 'ANTHROPIC_MODEL', warnings) ??
    readString(env.ANTHROPIC_MODEL)

  if (!baseUrl) {
    throw new Error('LLM_BASE_URL is required')
  }
  if (!apiToken) {
    throw new Error('LLM_API_TOKEN is required')
  }
  if (!model) {
    throw new Error('LLM_MODEL is required')
  }

  const timeoutMs = parseTimeout(readString(env.LLM_REQUEST_TIMEOUT_MS))
  const extraHeaders = parseExtraHeaders(readString(env.LLM_EXTRA_HEADERS_JSON))

  return {
    config: {
      baseUrl: normalizeBaseUrl(baseUrl, 'LLM_BASE_URL'),
      apiToken,
      model,
      timeoutMs,
      extraHeaders,
    },
    warnings,
  }
}
