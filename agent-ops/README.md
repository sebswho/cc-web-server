# Agent Ops Sidecar

`agent-ops` is an independent sidecar runtime that provides:

- Provider-agnostic Anthropic Messages API compatibility (`LLM_BASE_URL` + token)
- Local account auth (`Argon2id`) + JWT access/refresh flow
- Fine-grained RBAC for process monitor and control
- HTTP API + browser dashboard for AI coding process monitoring
- Supervisor restart loop suitable for `systemd` 7x24 operation

## Quick Start

1. Copy environment file:

```bash
cp agent-ops/.env.example .env
```

2. Fill required values:

- `AGENT_OPS_JWT_SECRET`
- `AGENT_OPS_BOOTSTRAP_ADMIN_PASSWORD`
- `LLM_BASE_URL`
- `LLM_API_TOKEN`
- `LLM_MODEL`

3. Start sidecar:

```bash
bun run agent-ops:dev
```

4. Open browser:

`http://127.0.0.1:4317/`

## Test + Validation

```bash
bun run agent-ops:test
bun run agent-ops:typecheck
```

## API Surface

Authentication:

- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `GET /api/auth/me`

Process monitoring:

- `GET /api/processes`
- `GET /api/processes/:id`
- `GET /api/processes/:id/events` (SSE)
- `POST /api/processes/:id/actions`

## RBAC Permissions

- `process.read`
- `process.control.start`
- `process.control.stop`
- `process.control.restart`
- `process.control.interrupt`
- `user.manage`
- `role.manage`
- `audit.read`

## Database Schema

Migration file:

- `agent-ops/src/db/migrations/0001_init.sql`

Core tables:

- `users`
- `roles`
- `permissions`
- `user_roles`
- `role_permissions`
- `refresh_sessions`
- `agent_processes`
- `process_events`
- `audit_logs`
