---
summary: Ownership and data flow across Haus Server, the Agent runner, Haus Computer, and Haus App.
read_when:
  - changing boundaries between Server, runner, Computer, or App
  - deciding where new product state or behavior belongs
---

# Architecture overview

```mermaid
flowchart LR
  app["Haus App (web, Electron, iPhone)"] <--> server["Haus Server"]
  server <--> runner["Agent runner"]
  server <--> computer["Haus Computer"]
```

| Surface | Owns |
| --- | --- |
| Haus Server (`apps/server`) | Identity, authorization, Servers, members, Chats, Messages, Tasks, Issues, Reminders, Triggers, attachments, Drive, MCP clients, model logins, desired Agent configuration, durable delivery, and synced execution evidence. |
| Agent runner (`apps/runner`) | Every Agent's loop: one long session per Agent on the Claude Agent SDK or Pi, kept on the runner's persistent volume, plus the `haus` CLI the Agent calls. |
| Haus Computer (`apps/computer`) | A machine attached to one or more Servers. It runs the Agent's machine tools (bash, edit, browser, desktop), syncs each Agent's `drive/` folder, runs reminder scripts, and reports usage and inventory. |
| Haus App (`apps/website`, `apps/ios-swift`) | Presentation, local settings, cache, optimistic rows, and direct Server calls. |
| `@haus/api` | Typed contracts shared by all of the above and the Agent CLI. |

[ADR 0057](../adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md) moved the loop off
Computers. A sleeping or crashed Mac no longer stops an Agent. It only fails that Agent's machine
tool calls, which answer at once with an offline outcome.

## Who talks to whom

- The App talks only to the Server. It never connects to a Computer or the runner, and never
  builds runner, session, or Computer routing ids.
- The runner holds one authenticated socket to the Server and serves every Server of a
  deployment. It has no database credentials. It reaches Haus through the scoped Agent API, the
  Server's MCP routes, and invocation frames.
- Each Computer opens one outbound attachment socket per Server. The Server never dials in.
- A machine tool call goes runner → Server → Computer. The Server resolves the target Computer
  and its access gate, and records the invocation before it runs, so it never reruns after an
  unknown outcome.

## What crosses the Server boundary

The Server stores canonical collaboration history, bounded turn summaries, token counts, and
execution journals synced by the runner ([ADR 0048](../adr/0048-execution-journals-sync-to-the-server.md)).
Model logins live encrypted on the Server, which pushes them to the runner's connection book
(`apps/runner/src/model-connections/`). Computers never hold model or MCP credentials. Agent
session state stays on the runner volume, and a Computer keeps only machine-local state: its
attachment credential, Drive folders, the invocation ledger, Computer secrets, and cached usage.

“Runtime” means a model family the runner serves. There is no standalone Haus Runtime service,
release, or updater.
