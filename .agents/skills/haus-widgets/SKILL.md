---
name: haus-widgets
description: Use when changing Haus visual or page fences, their render contracts, Agent authoring guidance, sandboxing, or legacy Widget replay.
---

# Haus Widgets

Agents author two fence types: inline `visual` HTML and `page`, which points at an HTML file the
Agent wrote. The old `artifact` fence is not read, and the closed Widget catalog is retired.
Historical Widget rows replay as fallback cards; they are not an extension point.

## Start

Read `docs/internals/widgets.md`, `docs/internals/pages.md`, and
`docs/adr/0010-widgets-use-tagged-fences.md`. They name the current source paths.

## Judgment

1. Change the API contract in `packages/haus-api/src/widgets/` first. Reject traversal, unknown
   props, oversized bodies, and unsupported fence kinds at the boundary.
2. Never widen the iframe's authority. Agent-authored HTML stays in an opaque-origin sandbox: no
   `allow-same-origin`, app DOM access, cookies, storage, or open network channel.
3. Keep visuals and pages distinct. A `visual` is the message body and renders inline. A `page`
   points at one confined `.html` or `.htm` file and opens beside the chat.
4. Authoring guidance lives in the seeded visuals skill,
   `packages/agent-workspace/src/visuals-skill/`. The managed prompt stays a short pointer to it.
5. Do not restore catalog schemas or renderers to support new output.
6. Update `docs/internals/widgets.md` or `docs/internals/pages.md` when the fence, sandbox,
   rendering, or ownership contract changes.

## Verify

```bash
bun test packages/haus-api/src/widgets
bun test packages/agent-workspace
bun run --filter @haus/api typecheck
bun run --filter @haus/website typecheck
bun run lint
```
