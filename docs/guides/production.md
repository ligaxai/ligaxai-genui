# Going to production

The library is safe by default: the model cannot run code, only your catalogue's components draw,
and only declared actions fire. What remains is your app's side: who can call your routes, where
your keys live, and what a view may link to. Go through this list before you launch.

## Keys and routes

- [ ] **Keys are server-only.** The LigaX key (`lgx_sk_…`) or your model key is read only in server
      code. Nothing named `NEXT_PUBLIC_…KEY` holds a secret. Check with
      `grep -rn "NEXT_PUBLIC_.*KEY" .`
- [ ] **Every route checks sign-in.** The chat route and the saved-state route answer only your
      signed-in users. The placeholder `currentUserId` that returns `null` is replaced with your
      auth check. An open route lets anyone spend your credit and run your agent's tools.
- [ ] **Cross-site posts are refused.** Each `POST` route compares the `Origin` header with your
      host. Behind a proxy that rewrites the host, compare with your public host instead.
- [ ] **The end user comes from the session.** `end_user: { id }` and `end_user_id` are set by your
      server from the signed-in user, never taken from the request body.
- [ ] **Button presses are checked on the server.** The route runs `parseAskEvent` on the `ask`
      field and writes the model's text with `askEventForModel`. It returns 400 on an invalid event.
- [ ] **Input is bounded.** The route caps the message length (8,000 characters in the examples).
- [ ] **Routes are rate-limited**, per user, with your usual tool (your platform's limiter, a
      middleware, a gateway).

## What a view may open

- [ ] **Links.** By default a link button may open any https site, after asking the person and
      naming the site. If your answers should only link to your own sites, set `allowedLinkHosts` on
      the provider: `allowedLinkHosts={['example.com', '*.example.com']}`.
- [ ] **Images.** An image component in a view loads only from hosts you list in
      `allowedImageHosts`; only add hosts you trust. Images written in the answer's markdown are
      never loaded: their description shows instead.
- [ ] **Your own actions.** Your `onAction` handler checks each action's `context` before acting on
      it, like any form input. Actions that change data go to the agent (return `false`), so the
      agent's approval rules apply.
- [ ] **Your own markdown renderer**, if you passed `renderMarkdown`, does not render raw HTML.

## Your own components

- [ ] Fixed values are enums, numbers and text have bounds, and ids have patterns. A bad prop never
      reaches your component, but tight rules also help the model get it right.
- [ ] The provider and the model know the same components: your own model gets the full catalogue in
      `genuiInstructions`; LigaX gets your components and adds the built-in ones itself.
- [ ] With LigaX, the inline catalogue holds only your components (no `extends: LIGAX_CATALOG`) and
      is under 16 KB serialised.

## Versions and supply chain

- [ ] **Pin exact versions** (`"@ligaxai/genui": "0.1.0"`, not `^0.1.0`) while the library is 0.x,
      and upgrade on purpose after reading the changelog.
- [ ] **Check the packages are genuine.** Every release is published from this repository's GitHub
      Actions with a signed provenance statement. Run `npm audit signatures` in your app; it should
      report verified attestations for `@ligaxai/genui` and `@ligaxai/genui-react`.
- [ ] Both packages are at the **same version**. They are released together.

## Quality

- [ ] **Test with your model and your questions.** Ask for the views your users will need (a
      comparison, a calculator, your own components) and check them. Smaller models write views less
      reliably; a broken line is dropped, and the written answer still makes sense.
- [ ] **Check the figures** in calculators your agent writes. The library calculates exactly what
      the model wrote: if the model's formula is wrong, the figure is wrong. Give your agent clear
      instructions for domain formulas (for example, "debt-to-income is monthly debt payments
      divided by monthly income, shown with the `ratio` format").
- [ ] **Check light and dark mode, a phone width, and the keyboard.** Tab through a view: every
      control should be reachable and show a focus outline.
- [ ] **Label AI content** if your industry requires it. The library does not add a label; put one
      around the answer.

## Saved state

- [ ] The saved-state route checks sign-in and names the signed-in user as the end user.
- [ ] A failed save is ignored or logged quietly; it should not interrupt the person.

## Monitoring

- [ ] Your routes log failures on the server, with the status and run id, but **never the key**, the
      full prompt, or the person's message if it may hold personal data.
- [ ] Watch for `ui_not_enabled`, `ui_inline_catalog_invalid` and `ui_too_large` from LigaX: they
      mean a configuration problem, not a user error. See [Troubleshooting](../TROUBLESHOOTING.md).

## Reporting a security problem

Please report vulnerabilities privately, as described in [SECURITY.md](../../SECURITY.md). The full
threat model is in [THREAT-MODEL.md](../THREAT-MODEL.md).
