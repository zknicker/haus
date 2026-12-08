---
summary: How to set up a worktree, run the local Haus stack (Server, runner, Computer, App), run it on Linux and in cloud sessions, run the iPhone app against it, and upgrade harness pins or add a model.
read_when:
  - running Haus locally or changing the managed development stack
  - changing local stack startup, ports, seeds, or developer verification
  - running or verifying the iPhone app in Simulator against a local Server
  - upgrading the runner's Claude Agent SDK or Pi pins, or adding a model
  - setting up or repairing a Linux or cloud agent session
---

# Development

## Set up a worktree

Use Bun `1.4.4`, the root `packageManager` pin. CI, release jobs, and the cloud install use the
same version. Run this in every fresh checkout or worktree:

```bash
bun run setup:worktree
```

It installs the frozen dependency graph with lifecycle scripts off, then downloads the pinned
HeroUI React Pro artifacts. Its two licensed registry credentials resolve from 1Password through
`.env.schema` ([environment](environment.md)). Codex worktrees run it from their setup hook and
Claude Code from the `SessionStart` hook in `.claude/settings.json`. A cold install moves several
gigabytes, so the hook has a long timeout. Cutting it short leaves HeroUI Pro without its
artifacts, and `bun run dev` then refuses to start: rerun `bun run setup:worktree`.

Upgrading `@heroui-pro/react` means bumping its declared peers in the same install:
`@heroui/react`, `@heroui/styles`, `react-aria-components`, `react-aria`, `react-stately`, and
`@react-aria/interactions`. `bunfig.toml` sets `auto = "disable"`, so nothing installs them for
you. Flip `frozenLockfile` to `false` for the install and restore it in the same change, then
rerun `bun run setup:worktree`. After any browser-runtime dependency change, restart the dev stack
so Vite rebuilds its optimized dependencies.

## Local stack

```bash
brew install postgresql@16 versitygw
bun run dev
```

`bun run dev` starts a PostgreSQL cluster, a Files storage gateway, Haus Server, the runner, Haus
Computer, and the website dev server. `bun run dev-app` runs the same stack inside the Electron
shell. The Services banner prints each URL.

Do not start a Homebrew PostgreSQL service. The stack owns its cluster, picks a loopback port, and
keeps the worktree's data across runs. On later boots it applies new checked-in migrations before
the Server starts. If that fails, the database predates the migration baseline: move
`~/.haus/dev/<worktree-id>/postgres` aside and rerun to bootstrap fresh.

Files bytes go to a per-worktree [versitygw](https://github.com/versity/versitygw) S3 gateway, so
uploads and Agent `drive/` folders work with no cloud credential. To use a real bucket, set
`HAUS_ARTIFACT_R2_ENDPOINT` and its credentials before `bun run dev`, and the stack skips the
gateway.

### Seed data

The first boot creates a demo Server with the Agents Blippy and Tiny, the `#all` channel, the
`#product` Project, and demo Tasks. Further idempotent seeds in `apps/server/src/development/`
fill the Inbox, Issues, Tasks, automations, and a UI gallery channel, so you can open any surface
without hand-building data. When `HAUS_OPENAI_API_KEY` or `HAUS_GEMINI_API_KEY` resolves, the seed
also stores it as the demo Server's image generation key unless Settings already has one.

`seed-server.ts` runs once per Server. To pick up a change to it, delete the demo Server row (its
Task chats and messages first) and reload the App.

The seeded Agents run on `gpt-5.6-sol` and `gpt-5.6-terra`. Agent turns run on the runner, which
gets model logins only from the Server, so connect a ChatGPT login in Settings → Models before you
expect replies ([model connections](../../specs/model-connections.md)). Storing a connection needs
`HAUS_SECRETS_KEY` from the Development `Secrets Key - Haus` item.

### State and ports

Each worktree keeps its own state under `~/.haus/dev/<worktree-id>/` (`computer`,
`object-storage`, `postgres`, `server/attachments`, and the runner's data). The stack reserves a
stable four-port group from the worktree path: the App uses the first port and the Server the
fourth. `dev-port` prints the first port.

- `bun run dev:shared` uses one shared workspace, `~/.haus/dev/haus-shared/`, across checkouts.
  Run one shared stack at a time.
- `HAUS_DEV_STACK_ID` picks the state directory name, and the port group then derives from it.
- `HAUS_DEV_PORT_BASE` picks the first port: `HAUS_DEV_STACK_ID=agent-a HAUS_DEV_PORT_BASE=43000 bun run dev`
  uses ports 43000 to 43003.
- `HAUS_COMPUTER_DATA_ROOT` or `HAUS_DATABASE_URL` point a run at specific state.

`.claude/launch.json` is gitignored. The `SessionStart` hook regenerates it each session with
`scripts/generate-claude-launch.mjs`, so Claude Code previews use this checkout's website port.

### Stop the stack

Press `Ctrl+C` or send `kill -TERM <dev-stack-pid>`. The stack stops the desktop, website,
Computer, and Server in order, then PostgreSQL last, so their teardown can still write. A second
`Ctrl+C` signals everything at once. In desktop mode, `Cmd+Q` unwinds the stack the same way.

## The runner

The runner (`apps/runner/`) runs every Agent turn. `bun run dev` mints a fresh `HAUS_RUNNER_TOKEN`,
starts the runner after the Server with `HAUS_SERVER_URL` and `HAUS_RUNNER_DATA_DIR` under the
worktree's state, and gives it a narrow environment with none of the Server's secrets. The runner
container, its network deny, and its proof script are in
[Haus Server deployment](haus-server-deploy.md#agent-runner-container).

## Upgrade a harness or add a model

The runner pins `@anthropic-ai/claude-agent-sdk` and the `@earendil-works/pi-*` packages to exact
versions in `apps/runner/package.json`. A bump is its own PR. Re-record the harness's replay
fixtures when the stream changes ([runtime drivers](../../specs/runtime-drivers.md)) and run the
[live runner tests](testing.md#live-runner-tests).

Adding a model is one entry in `apps/runner/src/model-catalog.ts`. Nothing checks a model id
against the vendor, so prove it end to end first: add it to `scripts/visuals-lab/models.mjs`, run
`bun run visuals:lab`, and run one question on it. That is a real model turn
([visuals lab](testing.md#visuals-lab)).

Haus Computer still embeds a Claude Code build pin (`claude-install.ts`) and a Codex manifest
(`apps/computer/src/runtime/codex/pin/`, `CODEX_CLI_VERSION` in `codex-executable.ts`), which
`validateComputerRuntimeAssets()` checks. To regenerate the Codex lockfile, run
`corepack pnpm@10.32.1 install --ignore-workspace --lockfile-only` beside a copy of the edited
manifest.

## Haus Computer on your machine

```bash
haus-computer status
haus-computer doctor
haus-computer logs 200
```

`status` shows each attachment's state. `doctor` checks local files and credential acceptance
without printing secrets. `logs` tails the resident service log.

- An expired device code is not resumed: rerun `haus-computer setup /<server-slug>`.
- A saved wrong account or origin needs `haus-computer login --replace`, then setup again.
- **Finishing the connection** means the browser approved but local storage has not finished.
  Leave the page open and rerun the same setup command; its saved idempotency key recovers the
  issued Computer.
- `logout` revokes the human session and stops the service. Every attachment and workspace stays
  for a later `start`.

## Linux and cloud sessions

`bun run dev` runs the whole stack on Linux. The macOS-only parts degrade:

- Computer Secrets keeps its 1Password token in the macOS Keychain, so connecting a vault fails.
- Browser finds Chrome or Chromium, but you start the browser yourself
  ([Browser](../internals/browser.md)).
- Files storage needs `versitygw` on `PATH` or `HAUS_VERSITYGW_BIN`.
- PostgreSQL outside Homebrew needs `HAUS_POSTGRES_BIN`. Never start a system PostgreSQL service.
  On root hosts, `scripts/postgres-server-account.mjs` runs the server as `postgres`.

Cloud sessions follow the fleet contract, set up with the `zknicker/agents` `cloud-agent-setup`
skill:

- `.agents/cloud/install.sh` installs Bun at the `packageManager` pin, PostgreSQL 16 (linked from
  `/usr/lib/postgresql/16/bin` onto `/usr/local/bin`), versitygw, the pinned Codex CLI, and
  `agent-browser`, then runs `bun run setup:worktree`. Rerunning it is safe.
- `.agents/cloud/start.sh` signs Codex in with the Development OpenAI key. `.agents/cloud/env.sh`
  exports `HAUS_POSTGRES_BIN`.
- Cursor (`.cursor/environment.json`) installs with `bootstrap.sh cursor-install`, starts with
  `bootstrap.sh cursor`, and opens a `dev-stack` terminal.
- Claude (`.claude/settings.json`) runs `bun run setup:worktree` on a local `SessionStart` and
  `bootstrap.sh claude` only when `CLAUDE_CODE_REMOTE` is true.
- The dev stack is not auto-started. Verify with `bun run dev`, read the ports from the Services
  banner, and use `bun run check:fast` as the quick check.
- There are no per-repository cloud secrets. Each platform provides
  `CLOUD_AGENTS_DEVELOPMENT_OP_TOKEN`, and values resolve from 1Password through `.env.schema`.
- Local apps sign in automatically through the loopback-only development session.

`bun run ui:capture -- <path-or-url>` screenshots the running website headlessly. `--video <dir>`
records a WebM, `--send <text>` types into the composer first, and `--wait <ms>` holds before the
screenshot (a minute or two catches an Agent's reply).

## Haus for iPhone in Simulator

A Debug build signs in automatically against a local Server. Start the stack, then:

```bash
cd apps/ios-swift && xcodegen generate --spec project.yml
```

```bash
xcrun simctl boot "iPhone 17 Pro"; xcrun simctl bootstatus "iPhone 17 Pro"
```

```bash
xcodebuild -project apps/ios-swift/Haus.xcodeproj -scheme Haus -destination 'name=iPhone 17 Pro' -derivedDataPath build/ios build
```

```bash
xcrun simctl install booted build/ios/Build/Products/Debug-iphonesimulator/Haus.app
```

```bash
SIMCTL_CHILD_HAUS_DEV_SERVER_ORIGIN="http://localhost:$(($(dev-port) + 3))" xcrun simctl launch booted chat.haus.ios
```

`SIMCTL_CHILD_` passes a variable to the launched app. Add
`SIMCTL_CHILD_HAUS_DEV_APP_ORIGIN="http://localhost:$(dev-port)"` when absolute shared-artifact
links should render as chips. A Debug build accepts only a loopback origin and remembers the last
one, so a later plain `xcrun simctl launch booted chat.haus.ios` reuses it. Without the variables
on a fresh install, the app opens production sign-in, which needs a real Google account. After
Settings → Sign Out, a Debug build shows "Sign in to local Server" to resume automatic sign-in.

## Activation preview

In development builds, `/prototype/activation` renders each activation scene (sign-in, Server
choice and creation, invitations, Computer login) with a fixture tRPC client from
`apps/website/src/features/activation-preview/`. No hosted Server or session is needed, and the URL
selects the scene. It proves layout, not authentication. To exercise the real opening, create a
fresh Server from Settings → Servers and reload its `/s/<slug>` URL.
