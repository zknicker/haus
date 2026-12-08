# Haus

Haus is a chat app for working with agents. Haus Server owns collaboration state and runs each
Agent's loop in its runner. Haus App is the React product surface in browsers and Electron. Haus
Computer runs an Agent's tools on an attached machine.

The repository, packages, API types, environment variables, and dev state keep the internal `haus`
name.

```text
Haus App -> Haus Server -> runner (Claude Agent SDK, Pi)
                       \-> Haus Computer (tools, drive/ folder)
```

## Repo layout

- `apps/server`: Haus Server and canonical collaboration state.
- `apps/runner`: the Agent runner beside the Server.
- `apps/computer`: Haus Computer.
- `apps/website`: Haus App, the React UI and the Electron shell.
- `apps/ios-swift`: Haus for iPhone.
- `apps/hosted-mcp`: the Python MCP connectors the Server hosts.
- `packages/haus-api`: `openapi.yaml` and the shared first-party contracts.
- `packages/haus-sdk`: the TypeScript client over the Haus API.

## Development

```bash
bun run setup:worktree
bun run dev
```

`bun run dev` starts PostgreSQL, Haus Server, the runner, Haus Computer, and the App dev server.
`bun run dev-app` adds the Electron shell. Each worktree gets its own state and ports; `dev-port`
prints the port group. See [Development](docs/operations/development.md) and
[Environment](docs/operations/environment.md).

`bun run desktop:build` builds the desktop app and DMG under `apps/website/electron-dist/`.

## Docs

Start with [docs/README.md](docs/README.md).
