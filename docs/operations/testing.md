---
summary: Which test lane proves which change and how to run each lane, including the opt-in lanes.
read_when:
  - choosing a verification lane or running one test file
  - changing `check:fast`, `check:heavy`, or the Quality workflow
  - running App e2e, `test:agents`, evals, visuals lab, or perf
---

# Testing

[Quality strategy](quality-strategy.md) decides what a test must prove and which tests we never
write. This page says which lane proves a change and how to run it.

## Run one file

Every package uses `bun test`. Run a single file while you work:

```sh
bun test apps/runner/src/turn/agent-sessions.test.ts
bun test packages/agent-prompt/src/managed-instructions.test.ts
```

Server tests need the Server's test setup, so run them from `apps/server`:

```sh
cd apps/server && bun test test/haus-server-production.test.ts
```

## Package gates

When the work is done, run lint and the gate for each package you touched.

| Touched path | Gate |
| --- | --- |
| `apps/server` | `bun run --filter @haus/server test` and `typecheck`. See [Server suite](#server-suite). |
| `apps/runner` | `bun run --filter @haus/runner test` and `typecheck` |
| `apps/computer` | `bun run --filter @haus/computer test` and `typecheck` |
| `apps/website` | `bun run --filter @haus/website test` and `typecheck` |
| `packages/agent-cli` | `@haus/agent-cli` test and typecheck, plus `apps/runner/src/haus/` tests and the Computer typecheck |
| `packages/haus-api` | `bun run --filter @haus/api check`, plus typecheck of the consuming apps you touched |
| `packages/haus-sdk` | `@haus/sdk` test and typecheck |
| `apps/ios-swift` | `swift test` from `apps/ios-swift`, and a Simulator build of the app target |

If a suite fails in code you did not touch, run the same file on an untouched checkout before you
chase it. Report the commands you ran and anything you did not verify.

## Change routing

For a change that matches several rows, run the union.

| Completed change | Required proof | Escalate when |
| --- | --- | --- |
| Docs only | `bun run docs:list`; check changed links | Generated output or executable examples changed. |
| App copy, tokens, or CSS only | `bun run lint`; typecheck if TS or TSX changed | An App e2e spec covers the changed behavior. |
| iPhone app | `swift test`; Simulator build | Text layout or rendering performance: the [HausRenderingTests target](../../apps/ios-swift/README.md#local-checks). A gesture, layout, or chrome change: drive the Simulator. |
| React presentation or local interaction | Focused behavior test; website typecheck | Shared primitives or several features: the website gate. Context or providers every transcript row reads: `transcript-render-isolation.test.tsx` and `render-budget.spec.ts`. |
| React query, cache, realtime, optimistic UI, or shared state | Focused regression; website gate | Reload, reconnect, or navigation: scoped App e2e. Polls, refetch, or socket recovery: `idle-silence.spec.ts`. A subscription or `select` on a kept view: `render-budget.spec.ts`. A realtime stream or its recovery: `realtime-server-restart.spec.ts`. |
| Route tree, shell, navigation, side pane, or layout | Website gate; scoped App e2e | Broad shell changes: the full App e2e suite. Kept views or router hooks: `render-budget.spec.ts`. Large App changes: the [perf sweep](../../.agents/skills/perf-haus-app/SKILL.md#perf-sweep). |
| Server API, authorization, PostgreSQL state, or realtime | Focused regression; server gate | The browser flow or reconnect behavior changed: App e2e. |
| A PostgreSQL migration added or edited | Seeded migration test; server gate; `bun run release:rehearse-migrations -- --ref <PR head SHA>` before merge, result in the PR ([Migration rehearsal](haus-server-deploy.md#migration-rehearsal)) | A merge from `main` brings more migrations: rehearse again. |
| Runner turns, harness drivers, normalizers, or a harness pin bump | Runner gate | The affected [live runner test](#live-runner-tests); a scoped `test:agents` scenario when deterministic proof cannot show the behavior. |
| Computer invocations, Drive sync, or local capabilities | Focused regression; Computer gate | A scoped `test:agents` scenario. |
| API or SDK contract | API or SDK gate; consumer typechecks | Behavior behind the contract changed: Server, runner, Computer, or App coverage. |
| Agent prompt or managed instructions | `bun test packages/agent-prompt` | The affected [eval](#evals) with `--baseline` (see AGENTS.md, "Agent System Prompt Changes"). |
| Live Agent behavior, agent-test kit, or eval harness | `bun run test:agents --only <name>` | Shared kit or prompt changes: the full `test:agents` set. |
| App to runner to model through the real browser | `bun run test:tracer` | Nothing. Behavior belongs in `test:agents`. |

## Check lanes

CI runs only `bun run check:fast`, on `pull_request` and on `push` to `main`. `bun run check` is
`check:fast` then `check:heavy`, and gates local work, cloud-agent runs, and release preflight.

| Lane | Contents | Runs in |
| --- | --- | --- |
| `check:fast` | `env:check`, `env:contract`, `lint`, `typecheck:fast` (api, agent-prompt, agent-cli, sdk, usage packages, Server, runner), `test:fast` (`packages`, `scripts`, `apps/website/electron`), `test:runner` | Quality CI, and `check` |
| `check:heavy` | `typecheck:licensed` (App, Computer), `test:licensed`, `test:app-unit`, `test:server`, `test:computer`, `build` | `check` only |
| Opt-in | `test:app`, `test:tracer`, `test:agents`, `eval`, `eval:sessions`, `eval:design`, live runner tests | By hand |

`lint` is `oxfmt --check`, then Oxlint through `bun scripts/lint/grandfather.ts --check`, then the
source-size, migration-constraint, and Effect migration checks.

A lane belongs in `check:heavy` when it needs something Quality CI must not do:

- The App typecheck, `test:app-unit`, and the desktop packaging check resolve the licensed
  `@heroui-pro/react` download. The packaging check is named `*.licensed-check.mjs` so `bun test`
  skips it, and `test:licensed` runs it.
- The Server suite starts real PostgreSQL clusters.
- `build` proves the deploy path.

`check:fast` pins the `test` lifecycle, so nothing in it reaches 1Password, and it must pass on
Linux. A macOS-only code path answers "nothing here" off darwin instead of calling a missing binary.

Electron main-process rules live in `.cjs` modules beside their caller, with `*.test.cjs` files in
`apps/website/electron`. They load no `electron` runtime and no HeroUI, so `test:fast` runs them.
A test that needs the HeroUI Pro stylesheet, such as the iOS agent-HTML token drift test, lives
under `apps/website/src` so it runs after the licensed download.

## Server suite

Server tests run against real PostgreSQL 16 from local binaries. Install PostgreSQL 16 or set
`HAUS_POSTGRES_BIN` to its bin directory.

`bun run --filter @haus/server test` runs `drizzle-kit check`, then `apps/server/scripts/run-tests.ts`.
That script starts one cluster and migrates a template database once. It then runs one
`bun test --parallel=N --no-isolate --only-failures --timeout=30000` per group:

- Workers are reused across files, so a worker pays the Server import once, not once per file.
- A file that needs a database still creates its own `CREATE DATABASE … TEMPLATE` copy, and one
  that boots a Server harness boots its own, so no two files share rows.
- The `private-network` group sets `HAUS_MCP_ALLOW_PRIVATE_NETWORKS=true` for the files listed in
  `privateNetworkTestFiles`, which reach real `127.0.0.1` servers through the MCP fetch guard.
  Every other file runs in the `server` group.

It runs every file even after a failure, prints only failing output, then the ten slowest files
from `node_modules/.cache/haus-server-test-timings` and a total.

- `HAUS_TEST_WORKERS` sets the worker count. The default is half the CPU count.
- To run chosen files through the script: `bun apps/server/scripts/run-tests.ts test/haus-claims.test.ts`.
  Paths are relative to `apps/server`, and the script picks each file's group.
- `bun test test/<file>.test.ts` works alone too. Each test database then starts its own cluster,
  and a `private-network` file needs `HAUS_MCP_ALLOW_PRIVATE_NETWORKS=true` set by hand.

`apps/server/test/postgres-cluster.ts` has three entry points:

- `startMigratedDatabase()`: a fresh database with every migration. Most tests reach it through
  `startHausServerHarness()` in `test/haus-server-harness.ts`.
- `startEmptyDatabase()`: an empty database, for migration tests that replay part of the chain.
- `startPostgresCluster()`: a cluster of the test's own, only for cluster-wide state such as roles,
  a non-default collation, or sibling databases.

## App e2e

`bun run test:app` runs Playwright against the real App and Server, on isolated ports, a throwaway
PostgreSQL cluster, and real Server-issued AppSessions. No Computer, runner, or model runs:
Agent-authored effects go through the public runner contract. Agent behavior belongs to
[agent tests](#agent-tests).

Run one spec while you repair a surface, from `apps/website`:

```sh
bun e2e/run-playwright.ts e2e/tests/messaging.spec.ts
```

Preflight checks that Google Chrome is installed and builds the SDK. App e2e and the
`*.browser.test.tsx` unit tests run in installed Chrome (Playwright channel `chrome`), not a
downloaded Chromium.

The Server starts the hosted Skool connector, so the package must exist. `bun run dev` builds it.
In a checkout that has never run the dev stack, build it once:

```sh
node scripts/package-hosted-mcp.mjs .context/hosted-mcp/skool
```

## Live runner tests

Live tests spend real quota, read a real login from the environment, and run only on request:

```sh
HAUS_RUN_LIVE_RUNNER_CLAUDE_TEST=1 HAUS_RUNNER_TEST_CLAUDE_SETUP_TOKEN=<token> bun test --timeout 120000 apps/runner/src/claude
HAUS_RUN_LIVE_RUNNER_PI_TEST=1 HAUS_RUNNER_TEST_XAI_API_KEY=<key> bun test --timeout 120000 apps/runner/src/pi/pi-driver-live.test.ts
HAUS_RUN_LIVE_RUNNER_PI_SEARCH_TEST=1 HAUS_RUNNER_TEST_GEMINI_API_KEY=<key> bun test --timeout 120000 apps/runner/src/pi/pi-web-search-live.test.ts
```

The Pi driver test also accepts `HAUS_RUNNER_TEST_CHATGPT_CREDENTIAL_FILE` instead of an xAI key,
and `HAUS_RUNNER_PI_LIVE_MODEL` to pick the model.

## Manual smoke

Prefer a live runner test or an agent test. If a manual check creates real Haus chats, start each
with an obvious first message such as `smoke <timestamp>: <purpose>`, record the chat ids, and
delete only those chats. If cleanup fails, report the ids you left.

## Agent tests

`bun run test:agents` runs headless scenarios against the real Server, runner, Computer, and model.
Scenarios drive the same tRPC and Agent API contracts the App uses. No browser runs.

```sh
bun run test:agents                            # every scenario
bun run test:agents --only mention             # names containing "mention"; repeat --only for more
bun run test:agents --list                     # scenario names, no live turns
bun run test:agents --json                     # machine-readable summary
bun run test:agents --lanes 4                  # override the lane count (default 3)
bun run test:agents --include-opt-in --only agent-composes-agent-creation --lanes 1
```

The lane needs `bun run dev`, one attached Computer, and a model connection for the test model's
provider (Settings → Models). Test Agents use `codex/terra` unless
`HAUS_AGENT_TESTS_MODEL=<runtime>/<model>` names another from `apps/runner/src/model-catalog.ts`.
A missing Gemini login is added from `HAUS_GEMINI_API_KEY`; connect Claude and ChatGPT logins by
hand. Run agent-test commands one at a time against a stack, because each run's startup sweeps the
previous run's records.

Some scenarios need setup the default stack lacks:

- `mcp-granted-lookup` and `captain-quick-check-*` add an Audit Ledger MCP on `127.0.0.1`. Start
  the stack with `HAUS_MCP_ALLOW_PRIVATE_NETWORKS=true bunx varlock run -- node ./scripts/run-dev-stack.mjs web`.
- `github-trigger-*` seed a fake GitHub installation through `scripts/agent-tests/github-world.mjs`
  and need the varlock environment:
  `bunx varlock run -- bun scripts/agent-tests/cli.mjs --only github-trigger --lanes 1`.
- `memory-feedback-*` overwrite a test Agent's `MEMORY.md`. Grade their evidence with
  `bun scripts/agent-tests/memory-feedback-grade.mjs [--since <stamp>] [--json]`.
- `agent-composes-agent-creation` needs the avatar fixture. Set these on both `bun run dev` and
  the test run:

```sh
HAUS_AGENT_E2E_AVATAR_FIXTURE=1 \
HAUS_AGENT_E2E_AVATAR_FIXTURE_PATH="$PWD/apps/website/public/prototypes/agent-avatar.png" \
HAUS_AGENT_E2E_AVATAR_REQUEST_LOG=/tmp/haus-agent-avatar-requests.jsonl \
bun run test:agents --include-opt-in --only agent-composes-agent-creation --lanes 1
```

### Write a scenario

A scenario is one file under `scripts/agent-tests/scenarios/` that exports a `name`, a one-sentence
`contract`, and a `run` that receives the kit. Keep it to one to three live turns. It declares the
Agents it needs by kind, and the lane creates fresh ones and retires them after the verdict.

- Settle the turn with `settleTurn`; never poll for prose.
- Assert structural Server state and a random marker string the prompt asked for: the chat, Task,
  claim, assignee, message count, and order. Never assert phrasing, tone, or length. The one
  exception is `scripts/agent-tests/voice-gate.mjs`, which rejects a few banned voice patterns.
- Prove silence: a settled turn with `outputProduced` false, no authored messages, and a delivery
  row in state `seen`.

Each run writes `summary.json` and one `transcript.json` per scenario under
`.context/agent-tests/<run>/`. Read the transcript before you rerun a failure. Created Agent and
chat ids go to `.context/agent-tests/state.json` (`state.<HAUS_DEV_STACK_ID>.json` with a stack id)
before use, so the next run sweeps a crashed run's leftovers by exact id.

## Full-stack tracer

`bun run test:tracer` is the one Playwright spec (`apps/website/agent-e2e/tests/live-tracer.spec.ts`)
that drives the real browser, Server, runner, and model: a mention typed in the composer reaches the
Agent and its reply renders. It proves the wire and nothing more.

## Evals

An eval measures Agent behavior as a rate: a named set of `test:agents` scenarios plus grader
profiles, run several times on a stack of its own.

```sh
bun run eval --list                               # registered evals and what each measures
bun run eval placement                            # 3 passes against this checkout
bun run eval placement --baseline origin/main     # the same passes against that commit too
bun run eval attention --passes 5 --model claude-code/opus --notes notes.md
```

Options: `--baseline <rev>`, `--passes <n>` (default 3), `--lanes <n>`, `--model <runtime>/<model>`,
and `--notes <file>` (Markdown for the report's "What was changed" section). The registry is
`scripts/eval/evals.mjs`. Grader profiles are data in `scripts/eval/profiles.mjs`.

Each build boots its own stack (`HAUS_DEV_STACK_ID=eval-<name>-change`, then `eval-<name>-base`),
one after the other, so a running `bun run dev` is unaffected. With `--baseline`, the eval reuses
or creates a detached worktree at `.claude/worktrees/eval-baseline-<sha>` and copies this
checkout's `scripts/agent-tests` and `scripts/eval` into it, so both builds run the same scenarios
and grader. Files-backed scenarios need `versitygw` on `PATH`.

Results land under `.context/evals/<eval>/<stamp>/` as `report.html` and `report.json`. The command
exits 1 only on infrastructure failure, never on a low rate. Scenarios that fail on infrastructure
are marked `⚠` and left out of the rate. Session variance swamps one run, so compare at least
three passes per build. The Jev judge score needs `HAUS_TYPESAFE_API_KEY`, which `bun run eval`
resolves through varlock.

To isolate one failing scenario: `bun run test:agents --only <name> --lanes 1` against `bun run dev`.

### Prompt changes

`bun test packages/agent-prompt` catches lost text and the size caps. Evals with `--baseline`
against the commit before the change catch lost behavior.

To test a prompt edit on a standing Agent, capture any failing-session evidence first, then reset
its session only, which keeps workspace memory and chat history. A new Channel does not reset the
session. Eval and `test:agents` Agents start fresh, so they need no reset.

## Session evals

`bun run eval:sessions` checks the session contract in `specs/sessions.md` end to end: cross-chat
continuity, serialization, mid-turn freshness, delivery after a reset, and model switches. It needs
`bun run dev`, two online Agents, and the seeded Channels, and restores the Agents' configuration
afterward.

## Design battery

`bun run eval:design` runs the visual prompts in `scripts/design-battery/battery.mjs` through a
running dev stack as real model turns and writes a `contact-sheet.html` of dark and light
screenshots under `scripts/design-battery/output/`. Judge it against
`scripts/design-battery/RUBRIC.md`, revise `packages/agent-workspace/src/visuals-skill/`, restart
the stack to reseed, and rerun. Flags: `--model <provider>/<model>`, `--keep-model`,
`--only <slug>`, `--reuse-chats`.

## Visuals lab

`bun run visuals:lab` serves a page (port 4390, `PORT` overrides) that shows what each model renders
under each version of the visuals skill. Every cell is a real model turn on the runner's own
harness, paid from a model connection in the dev Server, so `bun run dev` must be up with that
connection added. **Pressing Run spends real money.** Agents run the lab only when a person asks.

- **Current** is `packages/agent-workspace/src/visuals-skill/` in the working tree. To compare a
  revision, put it in `scripts/visuals-lab/skills/<name>/` (gitignored) with the same layout.
- Add a battery prompt in `scripts/visuals-lab/engine/prompts.mjs`; it shows up as a tab.
- The model lineup in `scripts/visuals-lab/models.mjs` must name models in
  `apps/runner/src/model-catalog.ts`.
- Runs land in `scripts/visuals-lab/results/<model>/<stamp>/` (gitignored).
- Each cell reports layout findings from `scripts/visuals-lab/engine/layout-probe.ts`.

The verdict is human. Judge a cell against `scripts/design-battery/RUBRIC.md` and the
Non-negotiables in the visuals skill's `SKILL.md`. "It rendered" is not "it looks right".

## Interaction performance

`bun run perf:web` drives real pointer interactions in installed Chrome against a running dev stack
and writes timings under `.perf/`. The rest of the toolkit is in `scripts/perf/`. Judge a change on
the prod bundle (`--serve-dist`) at CPU×1 and CPU×4 against a baseline taken before it. The
[perf-haus-app skill](../../.agents/skills/perf-haus-app/SKILL.md) owns the process and past results.
