# LigaX GenUI documentation

Start with the guide for your situation. The first two take you from installing to a working app;
the rest go deeper.

## Guides

| If you want to…                                           | Read                                                 |
| --------------------------------------------------------- | ---------------------------------------------------- |
| Add interactive answers to an app that uses a LigaX agent | [Quick start with LigaX](guides/quickstart-ligax.md) |
| Use your own model, an AG-UI agent or the Vercel AI SDK   | [Any model or agent](guides/any-model.md)            |
| Show your own products, orders or records in answers      | [Your own components](guides/your-components.md)     |
| Understand what the model writes, or debug a view         | [How views work](guides/how-views-work.md)           |
| Keep slider values and tabs after a reload                | [Keeping what people change](guides/saving-state.md) |
| Match your brand and dark mode                            | [Styling and theming](guides/styling.md)             |
| Prepare for launch                                        | [Going to production](guides/production.md)          |
| Fix something that does not work                          | [Troubleshooting](TROUBLESHOOTING.md)                |

## Reference

| Document                          | Contents                                                       |
| --------------------------------- | -------------------------------------------------------------- |
| [API reference](API.md)           | Every export of `@ligaxai/genui` and `@ligaxai/genui-react`.   |
| [Component reference](CATALOG.md) | The 32 built-in components: every prop and its allowed values. |
| [Format specification](SPEC.md)   | The exact rules for views, formulas, actions, A2UI and AG-UI.  |
| [Threat model](THREAT-MODEL.md)   | What the library defends against, and how.                     |

## Examples

Each example runs with a recorded answer, so it works without any key. Run `pnpm dev` in its folder.

| Example                                    | Shows                                                        |
| ------------------------------------------ | ------------------------------------------------------------ |
| [`ligax-api`](../examples/ligax-api)       | A LigaX agent through the public API, with a real recording. |
| [`own-model`](../examples/own-model)       | An OpenAI-compatible model, sent on as AG-UI events.         |
| [`ai-sdk`](../examples/ai-sdk)             | The Vercel AI SDK.                                           |
| [`agui-agent`](../examples/agui-agent)     | An AG-UI agent (Google ADK), with a real recording.          |
| [`a2ui-example`](../examples/a2ui-example) | The A2UI specification's own examples.                       |

## For maintainers

[Design decisions](DECISIONS.md) · [Release process](RELEASE.md) · [Status](STATUS.md) ·
[Contributing](../CONTRIBUTING.md)
