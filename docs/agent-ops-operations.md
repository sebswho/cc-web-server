# Agent Ops Operations Runbook (Ubuntu/Debian + systemd)

## 1. Install Unit

```bash
sudo install -D -m 0644 agent-ops/systemd/agent-ops.service /etc/systemd/system/agent-ops.service
sudo install -D -m 0640 agent-ops/systemd/agent-ops.env.example /etc/remake-claude-code/agent-ops.env
sudoedit /etc/remake-claude-code/agent-ops.env
```

## 2. Bootstrap + Start

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now agent-ops.service
sudo systemctl status agent-ops.service --no-pager
```

## 3. Restart

```bash
sudo systemctl restart agent-ops.service
sudo systemctl status agent-ops.service --no-pager
```

## 4. Log Diagnostics

```bash
sudo journalctl -u agent-ops.service -n 200 --no-pager
sudo journalctl -u agent-ops.service -f
```

## 5. Migration Dry-Run

`DATABASE_URL` must point to a Postgres instance.

```bash
DATABASE_URL='postgres://user:pass@127.0.0.1:5432/dbname' \
  bash scripts/agent-ops-migration-dry-run.sh
```

## 6. Rollback

1. Switch deployment symlink or checkout back to previous release directory.
2. Restore previous `/etc/remake-claude-code/agent-ops.env`.
3. Restart service:

```bash
sudo systemctl restart agent-ops.service
```

## 7. Common Failure Handling

- Startup exits with `Missing required environment variable`: verify `/etc/remake-claude-code/agent-ops.env`.
- Login fails: confirm bootstrap admin credentials and JWT secret are set.
- API returns 401 on every request: verify `authorization: Bearer <access token>` format.
- Process actions fail with 403: verify role contains specific control permission.
- Sidecar crashes repeatedly: inspect `journalctl`, then test locally with `bun run agent-ops:dev`.
