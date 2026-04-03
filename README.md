# remake-claude-code

A handover-ready repository scaffold for a Claude Code style coding agent project.

This directory previously only contained `src/` source files. It is now bootstrapped with essential repository metadata and collaboration docs so the project can be cloned, understood, and continued by a new team member.

## Current Status

- Source snapshot: present (`src/`, ~1900 files)
- Git repository: initialized (`main` branch)
- Base project files: added (`.gitignore`, `package.json`, `tsconfig.json`, docs)
- Dependency lockfile and exact runtime dependency versions: still need to be recovered from prior environment or upstream history
- Bun startup status: `bun run dev -- --help` is working

## Tech Signals (from source)

- Runtime: Node.js 18+ and Bun (code imports `bun:bundle`)
- Language: TypeScript / TSX
- App type: CLI coding agent with tool/task/plugin architecture
- Main entrypoint: `src/entrypoints/cli.tsx`

## Quick Start

1. Install prerequisites:
   - Node.js >= 18
   - Bun >= 1.2
2. Install dependencies:
   - `bun install`
3. Optional: inspect external imports before dependency recovery:
   - `bun run scan:imports`
4. Try starting CLI entrypoint:
   - `bun run dev -- --help`

## Repository Structure

- `src/`: application source code
- `agent-ops/`: sidecar daemon + API + Web monitor for 7x24 process operations
- `docs/dependency-recovery.md`: recovery guide for runtime dependencies
- `docs/agent-ops-operations.md`: systemd deployment and rollback runbook
- `docs/third-party-imports.txt`: generated baseline list of third-party imports
- `scripts/scan-imports.mjs`: helper script to list third-party imports
- `README.zh.md`: Chinese version of repository overview

## Recommended Next Steps

1. Recover exact dependency versions from previous lockfile or CI artifacts.
2. Add lint/format/test configuration once dependency graph is stable.
3. Add CI workflow (typecheck + test + build smoke check).
4. Record architecture and module ownership in `docs/`.

## Agent Ops (Provider Cutover Sidecar)

This repository now includes a scoped `agent-ops` subsystem for:

- Anthropic Messages API-compatible third-party gateway access
- Local account authentication (`Argon2id` + JWT access/refresh)
- Fine-grained RBAC process monitoring/control API
- Browser dashboard for observing and controlling coding worker processes
- `systemd` deployment assets for Ubuntu/Debian 7x24 runtime

Common commands:

- `bun run agent-ops:test`
- `bun run agent-ops:typecheck`
- `bun run agent-ops:dev`

## Local Bootstrap Notes

To make this incomplete source snapshot runnable in local development, this repo currently includes compatibility shims:

- `stubs/@ant/*`: local stub packages for private internal dependencies
- `stubs/color-diff-napi`: local stub package for missing native color diff exports
- Placeholder SDK generated files under `src/entrypoints/sdk/`
- Placeholder bundled skill markdown files under `src/skills/bundled/`
- Runtime `MACRO` fallback in `src/entrypoints/cli.tsx` for non-bundled execution

These shims are intentionally minimal and should be replaced with upstream sources when available.

## Collaboration Docs

- Contribution guide: `CONTRIBUTING.md`
- Security policy: `SECURITY.md`
- Changelog: `CHANGELOG.md`
- License status: `LICENSE`
