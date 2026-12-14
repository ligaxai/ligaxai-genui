# Contributing

## Branches

| Branch                       | Meaning                                                                           |
| ---------------------------- | --------------------------------------------------------------------------------- |
| `dev`                        | Integration. Every merge builds a dev snapshot (published only when switched on). |
| `main`                       | Released. Changes reach it only through a `dev` → `main` pull request.            |
| `feat/…`, `fix/…`, `chore/…` | Your work. Branch from `dev`, open the pull request into `dev`.                   |

Both long-lived branches are protected by rulesets: a pull request, one approving review, and the
`ci-gate` check are required; changes to workflows, the contributor list, `CODEOWNERS` or the
publish script also need the repository owner (`.github/CODEOWNERS`). Force-pushes and deletion are
blocked.

## The gate

```bash
pnpm check
```

This runs build, typecheck, Prettier, Vitest and publint. CI runs the same on Node 22 and 24 (Linux)
and Node 24 (Windows), checks that the release still packs with the right licence and metadata, and
audits the workflows with zizmor. `ci-gate` is the one required check.

Add a changeset (`pnpm changeset`) whenever a published package changes.

## Who can open a pull request

This repository is public. Anyone may open an issue. Pull requests are limited to collaborators
(Settings → General → Pull requests: **Collaborators only**); anyone else is asked to open an issue
instead. Becoming a collaborator is the owner's decision.

## Releases

Two channels on npm, the same package names (`@ligaxai/genui`, `@ligaxai/genui-react`):

| Channel | When                                            | Dist-tag | Install                       |
| ------- | ----------------------------------------------- | -------- | ----------------------------- |
| dev     | every merge to `dev`, as `X.Y.Z-dev.N`          | `dev`    | `pnpm add @ligaxai/genui@dev` |
| stable  | merging a versioned `dev` → `main` pull request | `latest` | `pnpm add @ligaxai/genui`     |

Both publish from GitHub Actions with npm trusted publishing (no npm token is stored anywhere) and
carry provenance. Each channel has an on/off repository variable. The full procedure, including the
one-time setup, is in [docs/RELEASE.md](docs/RELEASE.md).
