---
summary: Front door for first-party Haus contracts shared by Server, App, Computer, the runner, and the Agent CLI. Says which transport each caller uses; `bun run docs:list` routes to the per-area docs.
read_when:
  - looking for Haus API capability contracts
  - changing client-facing API docs or shared wire types
---

# Haus API

`packages/haus-api` defines the first-party contracts used by Haus Server, App, Computer, the
runner, and the managed Agent CLI. The App uses Server tRPC routers. A Computer uses the
authenticated attachment protocol, and the runner its own socket. A managed Agent's `haus` CLI
calls `/api/agent/*` through the runner's per-run loopback proxy. [Overview](overview.md) draws the
whole picture; `bun run docs:list` routes to the per-area docs in this folder.

There is no standalone SDK package.
