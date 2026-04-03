# Dependency Recovery Guide

This project snapshot contains a large TypeScript codebase but no historical lockfile.
Use this process to reconstruct runtime dependencies safely.

## 1. Generate Third-Party Import List

Run:

```bash
bun run scan:imports
```

This scans `src/` and prints unique non-relative package imports.
You can save the current baseline to:

```bash
node scripts/scan-imports.mjs > docs/third-party-imports.txt
```

## 2. Classify Dependencies

- Runtime dependencies: packages imported by production code paths
- Dev dependencies: type-only, tooling, lint/test/build helpers
- Internal/private packages: verify registry access and package scope

## 3. Restore Exact Versions (Preferred Order)

1. Previous teammate machine cache / lockfile backups
2. CI artifacts (install logs often include resolved versions)
3. Upstream fork or mirror repository
4. Controlled fresh pinning (`bun add` / `bun add -d`) plus integration validation

## 4. Verify Recovery

At minimum:

```bash
bun install
bun run check
bun run dev -- --help
```

## 5. Stabilize

- Commit generated lockfile
- Add CI to enforce deterministic installs
- Document any private registry setup in onboarding docs
