# Contributing

## Branching

- Default branch: `main`
- Feature branches: `feat/<short-topic>`
- Fix branches: `fix/<short-topic>`

## Local Workflow

1. Sync latest `main`
2. Create a new branch
3. Make focused changes with clear commit messages
4. Run local checks (`bun run check` at minimum)
5. Open PR with context, risk, and verification notes

## Commit Style

Recommended conventional prefixes:

- `feat:` new feature
- `fix:` bug fix
- `refactor:` refactor without behavior change
- `docs:` documentation only
- `chore:` tooling or maintenance

## Pull Request Checklist

- [ ] Scope is clear and minimal
- [ ] README/docs updated when behavior changes
- [ ] Risks and rollback strategy documented
- [ ] Manual verification steps listed
