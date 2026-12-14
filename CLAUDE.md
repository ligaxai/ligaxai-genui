# LigaX GenUI — agent guide

A TypeScript library that lets any agent answer with interactive UI. It is the extracted,
standards-aligned successor of the generative UI built into ligax-enterprise (`src/lib/genui/`,
`src/components/genui/` there). The requirement, plan and research that drove it live in the LigaX
platform repository (private); the decisions that matter here are recorded in `docs/DECISIONS.md`.

## Commands

| Task                                   | Command                                        |
| -------------------------------------- | ---------------------------------------------- |
| Install                                | `pnpm install`                                 |
| **The gate (must pass before "done")** | `pnpm check`                                   |
| Tests only (after a build)             | `pnpm test`                                    |
| Format                                 | `pnpm format`                                  |
| Changeset for a published change       | `pnpm changeset`                               |
| Pack the release locally (no publish)  | `node scripts/publish-packages.mjs pack <dir>` |

Node **24.12+** (`.nvmrc`): the toolchain (vite 8, vitest 5, jsdom) refuses older 24.x. With nvm:
`export PATH=$HOME/.nvm/versions/node/v24.12.0/bin:$PATH`. `pnpm` only, never npm or yarn.

## Layout

```
packages/genui         @ligaxai/genui        core: no framework, no DOM, platform-neutral
packages/genui-react   @ligaxai/genui-react  React/Next renderer; depends on the core
examples/*             private example apps (in the workspace, never published)
scripts/               release: snapshot-version.mjs, publish-packages.mjs, check-pack.mjs (npm, see docs/RELEASE.md)
```

A new subpath (`@ligaxai/genui/server`, …) is added in **three places together**: the package's
`exports`, its `tsdown.config.ts` `entry`, and a test. publint `--strict` fails a mismatch.

## Non-negotiables

1. **Model output is untrusted input.** No `eval`, `new Function`, model-driven dynamic `import()`,
   or `dangerouslySetInnerHTML`. Unknown component types are dropped. Only declared actions fire.
   Links and images pass an allow-list. Caps on size, count, depth and rate. See SECURITY.md.
2. **The core stays framework-free.** `packages/genui` imports no React, no DOM globals at module
   top level, nothing Node-only outside a `server` subpath. It must run in browsers, Node, Bun, Deno
   and edge workers.
3. **Standards first.** The wire formats are A2UI v1.0 and AG-UI 1.0. Where we extend them, the
   extension is namespaced and documented, and a conforming peer still works without it.
4. **This repository is public** (since 2026-12-11, Apache-2.0). Everything committed, including
   commit messages, pull request text and fixtures, is world-readable: no customer data, no
   workspace or tenant names, no internal hosts, project ids or private URLs. Releases go to npm
   only through `release.yml` with trusted publishing (docs/RELEASE.md); never publish by hand after
   the first release, and never add an npm token anywhere.
5. **The package names are `@ligaxai/genui` and `@ligaxai/genui-react`**, the scope the public SDKs
   use. They release together at the same version (linked changesets).
6. **No secrets, ever.** No tokens in `.npmrc`, code, tests or docs. Names only.
7. **Comments explain why**, in the style of ligax-enterprise and ligaxai-typescript.

## Branches, reviews and CI

Branch from `dev`, open a pull request into `dev`. `dev` → `main` by pull request only. Both are
protected by rulesets: one code-owner approval plus the `ci-gate` check. No force-push and no
deletion. The owner merges; agents never merge their own pull requests.

CI (`.github/workflows/ci.yml`): `pnpm check` on Node 22/24 Linux and Node 24 Windows, a
production-dependency audit, the dev-channel pack, and zizmor over the workflows. `ci-gate` is the
single required check. Workflow changes must keep zizmor clean
(`uvx zizmor@1.16.0 --offline --min-severity medium .github/workflows`).

## Living docs

`docs/STATUS.md` (what exists now) and `docs/DECISIONS.md` (why). Update both in the same change
when a decision or a capability lands.
