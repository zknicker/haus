---
summary: Run Haus locally, what the dev stack seeds, the iPhone app in Simulator, and Linux or cloud sessions.
read_when:
  - setting up a worktree, or the dev stack will not start or shows stale data
  - adding a UI state to the seeded demo workspace
  - running the iPhone app against a local Server
  - upgrading HeroUI Pro or a runtime CLI pin, or adding a model
---

# Development

## Setup

```bash
bun run setup:worktree
```

Run it in every fresh checkout. It installs the frozen dependencies and downloads the licensed HeroUI
Pro artifacts. A cold install moves gigabytes, so give it time: cutting it short leaves HeroUI Pro
without its files, `bun run dev` refuses to start, and Vite can cache the broken resolution. Rerun
setup, then restart the stack.

Install the local services once:

```bash
brew install postgresql@16 versitygw
```

Do not start a Homebrew PostgreSQL service. The stack owns its own cluster.

## The stack

```bash
bun run dev
```

`bun run dev-app` adds the Electron shell. `bun run dev:shared` shares one workspace across worktrees.
Ports come from the checkout path: the website is `dev-port` and the Server is that plus three. State
lives in `~/.haus/dev/<worktree-id>/`. Agents run real turns, so they need a model connection or a
signed-in runtime.

- Existing databases migrate at boot. If a migration fails, or Drive pushes fail with
  `base_revision_id does not exist`, move that worktree's `postgres` folder aside and restart.
- After changing a browser dependency, restart the stack so Vite rebuilds it.
- Files go to a local S3 gateway. Set `HAUS_ARTIFACT_R2_ENDPOINT` and its keys to use a real bucket.

### Gemini on this Mac's login

`bun run gemini:this-mac` adds a Gemini connection named **This Mac** to the running stack. Google's CLI
then reads the login it already keeps in your keychain, and Haus copies nothing. Sign in first with
`agy`. Only a dev stack's runner accepts this connection.

### Demo data

`apps/server/src/development/seed-*.ts` seeds one demo Server. Most seeds are idempotent and add what
is missing when the workspace opens. `seed-server.ts` runs once per Server: to rerun it, move the
worktree's `postgres` folder aside.

Add a new Task UI state to `seed-task-showcase-specs*.ts`, and a new message state to **#ui-gallery**.
`/prototype/activation` renders every sign-in and setup screen from fixtures.

## Upgrades

- **HeroUI Pro**: bump its peers in the same change (`@heroui/react`, `@heroui/styles`,
  `react-aria-components`, `react-aria`, `react-stately`, `@react-aria/interactions`). Bun does not
  install them for us. Set `frozenLockfile = false` for that install, restore it, and rerun setup.
- **Patched packages**: read [dependency patches](dependency-patches.md) first.
- **Codex CLI on a Computer**: edit `apps/computer/src/runtime/codex/pin/` and `CODEX_CLI_VERSION`, then regenerate
  the lockfile beside a copy of the manifest with
  `corepack pnpm@10.32.1 install --ignore-workspace --lockfile-only`.
- **Codex on the runner**: bump the exact `@openai/codex` version in `apps/runner/package.json`, then
  run `apps/runner/src/codex/`. Its tests run the real binary, and `codex-isolation.test.ts` lists
  every tool it may offer.
- **Antigravity on the runner**: change the version, the build number and the three hashes in
  `antigravity-binary.ts` from Google's
  [manifests](https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/linux_arm64.json)
  (also `darwin_arm64`, `linux_amd64`), then run `apps/runner/src/antigravity/`. Its tests run the
  real binary: the isolation test lists every tool it may offer, and the compaction and failure tests
  hold the texts and sizes Haus reads. Compare `antigravity-models.ts` with `agy models`.
- **A new model**: add it to `apps/runner/src/model-catalog.ts`, or `antigravity-models.ts` for Gemini. Nothing checks the id with the vendor,
  so run one real turn in the [visuals lab](testing.md#visuals-lab) before shipping.

## iPhone in Simulator

With the stack running, build and install the app, then launch it with the local Server's address:

```bash
xcodebuild -project apps/ios-swift/Haus.xcodeproj -scheme Haus -destination 'name=iPhone 17 Pro' -derivedDataPath build/ios build
```

```bash
xcrun simctl install booted build/ios/Build/Products/Debug-iphonesimulator/Haus.app
```

```bash
SIMCTL_CHILD_HAUS_DEV_SERVER_ORIGIN="http://localhost:$(($(dev-port) + 3))" xcrun simctl launch booted chat.haus.ios
```

It signs itself in. Later launches remember the address. Without it, a fresh install shows production
Google sign-in, which cannot be automated. Add `SIMCTL_CHILD_HAUS_DEV_APP_ORIGIN` with the website
origin when absolute shared-file links should become chips. After Sign Out, tap **Sign in to local
Server**.

Simulator cannot prove voice audio or glass layering. Check those on an iPhone.

## Linux and cloud sessions

The whole stack runs on Linux, with three differences:

- Connecting a Secrets vault fails, because its token lives in the macOS Keychain.
- Start the browser yourself, with a dedicated `--user-data-dir` and `--remote-debugging-port=0`.
- `versitygw` must be on `PATH` or in `HAUS_VERSITYGW_BIN`. A PostgreSQL 16 outside the usual paths
  needs `HAUS_POSTGRES_BIN`.

Cloud sessions are ready after `.agents/cloud/install.sh` and `start.sh`, which also sign Codex in. On
another Linux host, install the pinned Codex and run:

```bash
varlock printenv HAUS_OPENAI_API_KEY | codex login --with-api-key
```

Restart the stack after signing in. The dev stack does not start by itself in Claude sessions; Cursor
opens it in the `dev-stack` terminal. Never edit `.agents/cloud/bootstrap.sh` here: it is a copy from
`zknicker/agents`, and its `cloud-agent-setup` skill repairs this setup.

`bun run ui:capture -- <path-or-url>` takes a headless screenshot. `--video`, `--send` and `--wait`
record a clip, post a message first, or hold for a reply.
