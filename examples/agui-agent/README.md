# Example: an AG-UI agent

A reply from an AG-UI agent that sends A2UI surfaces (`ACTIVITY_SNAPSHOT`,
`activityType: "a2ui-surface"`), drawn by `@ligaxai/genui-react` through `fromAgUi`.

**The recording is real.** `recorded/adk-create.sse` and `recorded/adk-update.sse` are the two runs
of the AG-UI project's own published-package validation capture (2026-11-11: ag-ui-adk `f889498`
driving `gemini-3.8-flash`, native A2UI 1.0 basic catalogue), taken from
`middlewares/a2ui-middleware/__tests__/fixtures/adk-express-1.0-live.json` in
[ag-ui-protocol/ag-ui](https://github.com/ag-ui-protocol/ag-ui) (MIT, see `recorded/LICENSE`) and
written out as SSE, one event per message. Reasoning and state events were removed upstream.

```sh
pnpm dev                                   # replays the recording at /api/agent
AGUI_AGENT_URL=http://localhost:8000 pnpm dev   # or proxies to your running AG-UI agent
pnpm test                                  # the e2e on the recording (AT-5 b)
```

A person's action on a view goes back to the agent as the A2UI binding expects:
`agUiActionInput(event, message)` → `{ forwardedProps: { a2uiAction: { userAction } } }`.
