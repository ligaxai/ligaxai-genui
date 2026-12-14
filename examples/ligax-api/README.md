# Example: a LigaX agent through the public API

Your app asks a LigaX agent (its API profile) and draws the answer, views included.

- `server/handler.ts` is the route `genui init` writes for LigaX, with the caller check filled in:
  it refuses cross-site posts and anyone not signed in, starts a streamed run with the key **on the
  server**, names the signed-in user as `end_user`, asks for views with `ui`, and passes the run's
  event stream through. LigaX adds the drawing guidance on its side.
- `src/App.tsx` reads the stream with `fromLigaxRun`, draws it with `GenUiMessage`, and continues
  the same conversation with the `x-conversation-id` header.

```sh
LIGAX_BASE_URL=https://<your LigaX> LIGAX_API_KEY=… LIGAX_PROFILE_ID=prf_… pnpm dev   # your agent
pnpm dev                                                                            # the recording
pnpm test                                                                           # e2e on the recording
```

Turn on **Interactive answers in your app** on the API profile (LigaX → Settings → API), or the
answer is plain text.

**About the recording.** `recorded/run.sse` is a real LigaX public API stream, captured from a dev
run of a loan agent asked for a repayment calculator. Only the run and message ids were replaced.
