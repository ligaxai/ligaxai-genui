# Changesets

Every user-visible change to a publishable package ships with a changeset: run `pnpm changeset`,
pick the packages and the bump, and write one or two lines for the CHANGELOG.

The dev channel (`.github/workflows/release.yml`) reads the pending changesets to choose the base of
each `-dev.N` snapshot, so `0.0.0` plus a pending `minor` publishes as `0.1.0-dev.N`. There is no
stable channel yet; it arrives when the packages go public (see `docs/DECISIONS.md`).

The two packages are `linked`, so they move to the same version when released together.
