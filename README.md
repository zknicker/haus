# Haus

Haus is a chat app for working with agents. Haus Server owns collaboration
state, its runner runs the agents, Haus App is the React product surface in
browsers and Electron, and Haus Computer runs agents' tools on an attached
machine.

The repository, package namespace, API types, environment variables, and dev
state retain the internal `haus` name.

## Architecture

```text
Haus App -> Haus Server -> Agent runner -> models
                       \-> Haus Computer -> tools on a person's machine
```

`packages/haus-api` is the cross-boundary contract package. OpenAPI is the
wire source of truth, and the package also owns shared first-party contracts.

`packages/haus-sdk` is the TypeScript client over that API. Bots, webhooks,
automations, local tools, tests, and the app use the SDK/API
shape instead of a second protocol package.

## Repo Layout

* `packages/haus-api`: OpenAPI and shared Haus API contracts.
* `packages/haus-sdk`: TypeScript client wrapper for Haus API.
* `apps/server`: Haus Server and canonical collaboration state.
* `apps/website`: Haus App, including the React UI and Electron shell.
* `apps/runner`: the Agent runner, beside the Server.
* `apps/computer`: Haus Computer, which runs Agents' tools on a machine.

## Development

Install dependencies:

```bash
bun run setup:worktree
```

The setup keeps lifecycle scripts disabled, installs the frozen Bun dependency
graph, and explicitly downloads the pinned HeroUI React Pro artifacts. Both
licensed registry credentials it needs resolve from 1Password through the
committed `.env.schema`; there is no `.env` step. See
[docs/operations/environment.md](docs/operations/environment.md).

Run the full local stack:

```bash
bun run dev
```

`bun run dev` starts PostgreSQL, Haus Server, Haus Computer, and the App dev
server; `bun run dev-app` adds the Electron shell.

Dev state is isolated under the worktree-specific Haus dev root.

Local dev ports are derived from the worktree path so multiple worktrees can run
at once. Use `dev-port` to inspect the assigned port group.

## Desktop Build

Build a debug desktop app and DMG:

```bash
bun run desktop:build
```

The macOS outputs are written under `apps/website/electron-dist/`.

## Docs

Run `bun run docs:list` to see each doc and when to read it. Terms are in
[CONTEXT.md](CONTEXT.md).
