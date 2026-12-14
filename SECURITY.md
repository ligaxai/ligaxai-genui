# Security

This library draws screens from text a model wrote, so it treats every model output as untrusted
input.

## Rules every change keeps

1. **No code execution from model output.** No `eval`, `new Function`, dynamic `import()` of model
   strings, or `dangerouslySetInnerHTML` with model text. Expressions use the built-in expression
   language only.
2. **Catalog-only rendering.** An unknown component type is dropped and reported, never guessed.
3. **Declared actions only.** An event fires only if the catalog declares it. Its payload is
   validated before it leaves the browser.
4. **Allow-listed links and images.** URL schemes and hosts pass a consumer-controlled allow-list.
   `javascript:` and `data:` (except declared image types) are always refused.
5. **Limits.** Message size, component count, nesting depth and update rate are capped. The caps are
   configurable down, not off.
6. **No secrets in the browser.** API keys stay on the server; the browser gets short-lived tokens.
7. **No secrets in this repository.** No tokens, keys, customer data or `.env` files. The committed
   `.npmrc` never holds a token.
8. **Supply chain.** Actions are pinned to commit SHAs. The publishing job installs and builds
   nothing. Dependencies are added sparingly; the core aims for zero runtime dependencies.

## Reporting a vulnerability

Email **security@ligaments.ai**, or use **Report a vulnerability** on this repository's Security tab
(GitHub private vulnerability reporting), with a description and steps to reproduce. Please do not
open a public issue, pull request or discussion for a security report. We acknowledge reports within
2 business days and tell you when a fix ships; we credit reporters who want to be credited.

## Supported versions

The latest minor release of `@ligaxai/genui` and `@ligaxai/genui-react` receives security fixes.
Pre-releases under the `dev` dist-tag are for testing and receive none.

## How releases are protected

- Packages are published from GitHub Actions with npm trusted publishing: no npm token exists to
  leak, and every release carries a provenance statement linking it to the commit and workflow that
  built it (`npm audit signatures` checks it).
- The job that publishes installs nothing and builds nothing; it only publishes tarballs packed by
  an earlier job.
- Only the `dev` and `main` branches can publish, each through its own protected environment.
