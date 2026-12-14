# Releasing

How `@ligaxai/genui` and `@ligaxai/genui-react` get from this repository onto npm. The library went
public on 2026-12-11 (see "Going public" in [DECISIONS.md](DECISIONS.md)); the release flow is the
one `ligaxai-typescript` uses, copied so both libraries are released the same way.

## Channels

| Channel | Trigger                                                 | Version       | Dist-tag | Environment | Switch                 |
| ------- | ------------------------------------------------------- | ------------- | -------- | ----------- | ---------------------- |
| dev     | every push to `dev`                                     | `X.Y.Z-dev.N` | `dev`    | `npm-dev`   | `PUBLISH_DEV_ENABLED`  |
| stable  | merging a versioned `dev` → `main` release pull request | `X.Y.Z`       | `latest` | `npm`       | `PUBLISH_MAIN_ENABLED` |

The switches are repository **variables** (Settings → Secrets and variables → Actions → Variables).
Anything other than the exact string `true` is off. With the dev switch off, `dev` still builds and
packs, so a broken release is caught; with the main switch off, `main` does nothing.

## How a release is protected

- **No npm token.** The publish jobs hold only `id-token: write`, which npm trusted publishing
  exchanges for a short-lived publish credential. npm accepts it only from this repository, this
  workflow file (`release.yml`) and the named environment.
- **Provenance.** Every version published from Actions carries a signed provenance statement naming
  the commit and workflow run. `npm audit signatures` verifies it in a consumer.
- **The publishing job runs no third-party code.** It installs nothing and builds nothing: it
  downloads the tarballs an earlier job packed and runs `npm publish` on each
  (`scripts/publish-packages.mjs`).
- **Versions only go up**, and a `-dev.N` build can never be published as `latest` (or the reverse):
  the script refuses.
- **Branch-restricted environments.** `npm-dev` deploys only from `dev`, `npm` only from `main`.
- **The repository's own guard rails**: rulesets on `dev` and `main`, pull requests from
  collaborators only, workflow and release-script changes owned by the repository owner
  (`.github/CODEOWNERS`), SHA-pinned actions and zizmor in CI.

## Every release

- [ ] Every change to a published package has a changeset (`pnpm changeset`). The two packages are
      linked: they always release at the same version.
- [ ] `pnpm check` passes and `ci-gate` is green on the pull request. CI also packs the release and
      checks each tarball's licence, `publishConfig.access` and repository URL.
- [ ] `docs/STATUS.md` and `docs/DECISIONS.md` describe what is shipping.
- [ ] No secrets anywhere: no tokens in `.npmrc`, code, tests or docs.

**Dev:** merge into `dev`. The run publishes `X.Y.Z-dev.<run>` under `dev`.

**Stable** (as in ligaxai-typescript):

1. Open the `dev` → `main` release pull request. In it, run `pnpm run version`
   (`changeset version`): it bumps both packages and writes their changelogs from the pending
   changesets. Commit the result to the release pull request. Doing it there, not through the
   Changesets bot, matters: a pull request the bot opens with the workflow token never runs CI, so
   the required `ci-gate` check could never pass on it.
2. Merge it with **Create a merge commit** (never squash). Then check that `dev` still exists: the
   repository deletes a pull request's head branch on merge, and the owner's ruleset bypass lets
   that deletion through for `dev` too (it happened on the first stable release, 2026-12-14). If it
   is gone, press **Restore branch** on the merged pull request.
3. The Release workflow builds and waits in the `npm` environment: open the run and choose **Review
   deployments → npm → Approve and deploy**.
4. It publishes under `latest` and tags `@ligaxai/genui@X.Y.Z` and `@ligaxai/genui-react@X.Y.Z`.

A merge to `main` with no new version still pauses in the `npm` environment; approving it publishes
nothing (versions already on npm are skipped). Reject it instead.

## One-time setup (owner)

Done once, when the repository moved to the public `ligaxai` organisation (2026-12-14). Steps 1 and
2 are done and recorded here as the configuration to keep; steps that need the owner's npm account
cannot be done by an agent.

1. **The public repository** `ligaxai/ligaxai-genui` starts from **one fresh commit**, not the
   internal history (see "Going public" in DECISIONS.md: the internal history names a workspace).
   The internal repository is archived as the full record.
2. **Repository settings**, as in ligaxai-typescript plus code scanning:
   - General: Issues on; Wikis, Projects and Discussions off. **Pull requests: Collaborators only.**
     Merge commits allowed (rulesets allow only merge commits into `dev` and `main`); branches are
     deleted after merge; web commits need a sign-off.
   - Code security: Dependabot alerts and security updates, **secret scanning**, **push
     protection**, **private vulnerability reporting** and CodeQL default setup are on.
   - Actions: actions must be pinned to a full commit SHA; the workflow token is read-only and
     cannot approve pull requests; workflows from every external contributor wait for approval.
   - Rulesets: **Protect main and dev** requires a pull request (one approval, code-owner review,
     last-push approval, resolved threads, stale approvals dismissed, merge commits only) and an
     up-to-date `ci-gate`, and blocks creation, deletion and force-push. **Release tags — owner
     only** guards `v*` and `@*` tags. The owner may bypass both: GitHub does not let an author
     approve their own pull request.
   - Environments: `npm-dev` deploys only from `dev`; `npm` only from `main`, with the owner as
     required reviewer, so no stable version publishes without a click.
   - Variables: `PUBLISH_DEV_ENABLED` and `PUBLISH_MAIN_ENABLED` start as `false`.
3. **First publish from your machine** (npm attaches a trusted publisher only to a package that
   exists). Logged in to npm as an owner of the `@ligaxai` scope, with 2FA:

   ```bash
   git checkout dev && git pull
   pnpm install --frozen-lockfile && pnpm check
   node scripts/snapshot-version.mjs dev.0
   node scripts/publish-packages.mjs release dev
   git checkout -- packages   # the stamped versions are never committed
   ```

   This publishes `0.1.0-dev.0` of both packages under `dev` only; `latest` stays empty until the
   first stable release from Actions, which carries provenance.

4. **Trusted publishers on npm.** For each of `@ligaxai/genui` and `@ligaxai/genui-react`: package
   page → Settings → Trusted Publisher → GitHub Actions, organisation `ligaxai`, repository
   `ligaxai-genui`, workflow `release.yml`. Add it **twice**, once with environment `npm-dev` and
   once with `npm` (npm allows up to 10 per package). Then, under Publishing access, choose "Require
   two-factor authentication and disallow tokens".
5. **Switch the channels on**: set `PUBLISH_DEV_ENABLED` and `PUBLISH_MAIN_ENABLED` to `true`.
6. **First stable release** (`0.1.0`): follow "Stable" above. Check:
   `npm view @ligaxai/genui dist-tags` shows `latest: 0.1.0`, and `npm audit signatures` in a
   consuming app reports a verified attestation.

## Retired: the GitHub Packages dev channel and packed tarballs

Until 2026-12-11 the dev channel published to GitHub Packages, renamed to `@ligax-ai/*`, and the
LigaX apps installed packed tarballs kept in their own repositories (`vendor/genui/` in
ligax-enterprise). Both are replaced by npm: an app depends on `@ligaxai/genui` and
`@ligaxai/genui-react` at an exact version, like any other package.
