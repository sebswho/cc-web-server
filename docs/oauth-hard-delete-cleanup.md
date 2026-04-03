# OAuth Hard Delete Cleanup

## Scope

Phase 2 removes Anthropic OAuth as a supported runtime path for this build.
This cleanup intentionally focuses on:

- user-visible login/logout/setup-token entrypoints
- user-facing retry or recovery copy that still points to `/login` or `claude auth login`
- provider fallback paths that still accept legacy Anthropic env configuration
- explicit regression gates that block reintroduction of removed guidance

## Batch A: Command And Service Removal

Completed in this branch before the cleanup pass below:

- hard-deleted `auth login`, `auth logout`, `/login`, `/logout`, and `setup-token` command surfaces
- deleted `src/cli/handlers/auth.ts`
- deleted `src/commands/oauth-refresh/index.js`
- deleted `src/services/oauth/auth-code-listener.ts`
- deleted `src/services/oauth/crypto.ts`
- converted `src/services/oauth/index.ts` into a hard-delete stub
- forced third-party compatibility into phase 2 mode and blocked OAuth commands centrally

## Batch B: User-Facing Copy Cleanup

This cleanup pass removed residual login guidance from the following user-visible paths:

- bridge and remote-control eligibility messages
- teleport and session-ingress auth/session-expiry messages
- voice-mode enablement and connection failures
- remote trigger and remote agent precondition failures
- channels notifications and MCP warning toasts
- existing-subscription startup notification
- `claude ssh` help text
- managed auth organization-verification guidance

All of these paths now point to the phase-2 provider-compatible configuration path or clearly state that the OAuth-dependent feature is unavailable in this build.

## Batch C: Shared Hard-Delete Messaging

Centralized in `src/utils/oauthHardDelete.ts`:

- command removed message
- feature removed message
- authentication removed message
- session-expired message
- subscription-activation unavailable message

Using the shared helper keeps copy consistent and makes future cleanup diffs easier to review.

## Regression Gates

- `tests/oauth-hard-delete.test.ts`
  - verifies shared hard-delete messaging
  - verifies the new auth/session-expiry guidance does not regress to `/login`
  - scans a curated list of user-visible files and fails if legacy login guidance reappears
- `agent-ops/tests/compat-fence.test.ts`
  - verifies phase-2 compatibility fencing stays enabled
- `agent-ops/tests/llm-config-and-adapter.test.ts`
  - verifies the provider-compatible env contract
  - rejects legacy Anthropic env fallback after hard delete

## Intentional Residuals

The repository still contains many `oauth` identifiers. They are not all Anthropic login surfaces, and not all are safe to rename or delete in this PR.

Intentionally preserved in this branch:

- standards-based MCP OAuth support under `src/services/mcp/*`
- backend contract naming such as `/api/oauth/*` and `constants/oauth.ts` that still back transport code
- deep internal auth/account plumbing under `src/services/oauth/client.ts`, `src/services/oauth/getOauthProfile.ts`, and related readers that are now fenced off by phase-2 behavior
- analytics and persisted config fields that still carry historical `oauth*` naming

These residuals should be treated as a follow-up extraction or backend-contract cleanup, not as user-facing Anthropic OAuth entrypoints.

## Review Focus

For this PR, reviewers should prioritize:

- no surviving user-facing `/login` or `claude auth login` guidance
- no legacy `ANTHROPIC_*` runtime fallback in the new provider-compatible path
- clear failure behavior for OAuth-only features
- narrow, reviewable diffs over speculative deep refactors
