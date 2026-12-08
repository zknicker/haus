---
summary: Front door to the Haus docs. Where each kind of doc lives and which doc to open first for the common areas.
read_when:
  - looking for Haus's docs map or architecture entrypoints
  - changing top-level docs navigation
---

# Haus docs

Haus is a chat app where people and Agents work together in Channels, DMs, and Tasks. Haus Server
owns collaboration state and runs each Agent's loop in its runner. Haus App renders it in browsers,
Electron, and the iPhone app. Haus Computer runs an Agent's tools on an attached machine.
`CONTEXT.md` defines the product nouns.

Run `bun run docs:list` to find docs by their `read_when` hints.

| Folder | Holds |
| --- | --- |
| `features/` | User-facing capabilities |
| `api/` | API and SDK contracts |
| `internals/` | Architecture, ownership, data model, and frontend structure |
| `operations/` | Development, testing, releases, and deployment |
| `adr/` | Accepted decisions |
| `../specs/` | Detailed product contracts |

## Start here

| Need | Read |
| --- | --- |
| Server, App, Computer, and runner boundaries | [Architecture overview](internals/architecture-overview.md) |
| Hosted Servers, membership, Channels | [Haus Server](internals/haus-server.md) |
| Agent turns and delivery | [Runtime drivers](../specs/runtime-drivers.md), [Agent delivery](internals/agent-daemon-delivery.md) |
| Data model | [Data model](internals/data-model.md) |
| Agents API | [Agents API](api/agents.md) |
| Local development | [Development](operations/development.md) |
| Testing | [Testing](operations/testing.md) |
| Environment and secrets | [Environment](operations/environment.md) |
