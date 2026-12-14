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
- **The repository's own guard rails**: rulesets on `dev` and `main`, the contributor allow-list
  (`.github/CONTRIBUTORS`), workflow and release-script changes owned by the repository owner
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
2. Merge it with **Create a merge commit** (never squash).
3. The Release workflow builds and waits in the `npm` environment: open the run and choose **Review
   deployments → npm → Approve and deploy**.
4. It publishes under `latest` and tags `@ligaxai/genui@X.Y.Z` and `@ligaxai/genui-react@X.Y.Z`.

A merge to `main` with no new version still pauses in the `npm` environment; approving it publishes
nothing (versions already on npm are skipped). Reject it instead.

## One-time setup (owner)

Done once, when the repository moves to the public `ligaxai` organisation. Steps that need the
owner's npm or GitHub account cannot be done by an agent.

1. **Create the public repository** `ligaxai/ligaxai-genui` (empty: no README, licence or
   `.gitignore`) and push **one fresh commit**, not the internal history (see "Going public" in
   DECISIONS.md: the internal history names a workspace). From a clone of the internal repository,
   once this change is merged into its `dev`:

   ```bash
   git checkout dev && git pull
   git checkout --orphan public-main
   git commit -m "LigaX GenUI 0.1.0 — first public commit"
   git remote add public https://github.com/ligaxai/ligaxai-genui.git
   git push public public-main:main public-main:dev
   ```

   Then archive the internal repository (Settings → Archive), with its README pointing at the public
   one. All further work happens in the public repository.

2. **Repository settings** (Settings):
   - General → Features: Issues on; Wikis, Projects and Discussions off.
   - Code security: Dependabot alerts and security updates on; **Secret scanning** and **Push
     protection** on; **Private vulnerability reporting** on; CodeQL default setup on.
   - Actions → General: "Require approval for all external contributors"; Workflow permissions "Read
     repository contents".
   - Rules → Rulesets: `dev` and `main` require a pull request with one approval and the `ci-gate`
     check, with "Require review from Code Owners" on; block deletion and force-push; `main` also
     requires resolved threads and an up-to-date branch. GitHub does not let an author approve their
     own pull request, so either add a second maintainer (their login also goes in
     `.github/CONTRIBUTORS`) or put yourself on the ruleset's bypass list **for pull requests
     only**, as in the internal repository.
   - Environments: `npm-dev` with deployment branch `dev` only; `npm` with deployment branch `main`
     only **and a required reviewer** (you), so no stable version publishes without a click.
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
