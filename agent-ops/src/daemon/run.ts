import { createAgentOpsServer } from '../api/server'
import { loadLLMConfig } from '../llm/config'

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`)
  }
  return value
}

function parsePort(raw: string | undefined, fallback: number): number {
  if (!raw) {
    return fallback
  }

  const parsed = Number.parseInt(raw, 10)
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 65535) {
    throw new Error(`Invalid AGENT_OPS_PORT: "${raw}"`)
  }
  return parsed
}

async function main(): Promise<void> {
  // Validate LLM connectivity configuration on boot so runtime failures are fast.
  const { warnings } = loadLLMConfig(process.env)
  for (const warning of warnings) {
    process.stderr.write(`[agent-ops] ${warning}\n`)
  }

  const app = await createAgentOpsServer({
    host: process.env.AGENT_OPS_HOST ?? '0.0.0.0',
    port: parsePort(process.env.AGENT_OPS_PORT, 4317),
    jwtSecret: requiredEnv('AGENT_OPS_JWT_SECRET'),
    bootstrapAdmin: {
      username:
        process.env.AGENT_OPS_BOOTSTRAP_ADMIN_USERNAME?.trim() || 'admin',
      password: requiredEnv('AGENT_OPS_BOOTSTRAP_ADMIN_PASSWORD'),
      displayName:
        process.env.AGENT_OPS_BOOTSTRAP_ADMIN_DISPLAY_NAME?.trim() || 'Admin',
    },
  })

  process.stdout.write(`[agent-ops] server started at ${app.baseUrl}\n`)

  const shutdown = async (signal: string) => {
    process.stdout.write(`[agent-ops] received ${signal}, shutting down...\n`)
    await app.stop()
    process.exit(0)
  }

  process.on('SIGINT', () => {
    void shutdown('SIGINT')
  })
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM')
  })
}

void main().catch(error => {
  const message =
    error instanceof Error ? error.stack ?? error.message : String(error)
  process.stderr.write(`[agent-ops] fatal: ${message}\n`)
  process.exit(1)
})
