---
summary: Testing strategy for choosing focused lanes, writing durable tests, keeping suites current, and avoiding unnecessary route or smoke coverage.
read_when:
  - adding tests, changing execution-runtime contracts, or choosing a verification lane
  - running a live runtime-driver test (Claude Code, Codex, Grok Build) against a real CLI
  - changing OpenAPI, Server stores, SDK, App e2e, or Computer execution behavior
  - adding or changing an agent-behavior scenario under scripts/eval/ or scripts/agent-tests/
  - running or changing an eval (`bun run eval`, scripts/eval/), or comparing a change against a baseline commit
  - changing lint rules, source-size policy, or Quality CI gates
  - changing Haus Nova, Haus Kit or a desktop comparison
  - changing the visuals lab, its battery, or how rendered visuals are judged
  - measuring or changing App interaction performance (chat switch, profile open, pop-in)
---

# Testing

Verify at the owner of the changed rule with the smallest lane that can fail.

## Development Cycle

Complete the requested behavior and cleanup, then select proof from the final
diff.

Run a focused test during implementation only when it is part of reproduction
or TDD, when the next design decision depends on its result, or when long,
sweeping, or risky autonomous work would benefit from a checkpoint. At roughly
ten minutes of uninterrupted implementation, consider a checkpoint when it
can prevent compounding risk.

When an iteration check is warranted, run one test file:

```sh
# server, Computer, and website (bun test; run from the package directory)
cd apps/server && bun test test/haus-server-production.test.ts
cd apps/computer && bun test src/harness/instructions.test.ts
cd apps/website && bun test src/features/shell/sidebar-chat-list.test.ts
```

After development is complete, use [Change Routing](#change-routing) and gate
the affected behavior. Nontrivial code changes normally use the touched
package gates:

```sh
bun run lint
bun run --filter @haus/<touched-package> typecheck
bun run --filter @haus/<touched-package> test
```

Each package gate includes its tests and typecheck:

| Touched path | Gate |
| --- | --- |
| `apps/server` | `@haus/server test` + `typecheck`. See [Server suite](#server-suite). Avatar generation tests inject a deterministic fake provider and never call OpenAI. |
| `apps/computer` | `@haus/computer test` + `typecheck` |
| `packages/agent-cli` | `@haus/agent-cli test` + `typecheck`, plus the runner's `src/haus/` tests and the Computer typecheck |
| `apps/website` | `@haus/website test` + `typecheck` |
| `packages/haus-api` | `@haus/api check`, plus typecheck of the consuming apps you touched |
| `packages/haus-sdk` | `@haus/sdk test` + `typecheck` |
| Browser-level contracts (navigation, reload, websocket, chat flows, layout) | `bun run test:app`, scoped to the affected spec file when possible |
| Execution runtimes, runtime drivers, provider auth wiring, or a runtime CLI pin bump | `@haus/runner test` + `typecheck`, plus `@haus/computer test` + `typecheck` when the Computer's logins or runtime installs change; add the affected [live runtime test](#live-runtime-tests), and a scoped `bun run eval` scenario when deterministic proof is insufficient |

Rules that keep runs cheap and honest:

* Every code change runs `bun run lint` at handoff. Use `bun run lint:fix` for
  fixes. Lint is Ultracite on Oxlint (`oxlint.config.mts`) and Oxfmt
  (`oxfmt.config.mts`); the repo's own rules live in `scripts/lint/haus-rules`,
  each with valid and invalid cases. Lint enforces a cyclomatic-complexity
  ceiling of 20 and a 300-line source-file limit.
  The same rules apply to existing and new source. The landmines preset and
  `scripts/lint/landmines.mts` enforce inferred returns, concise code without
  prose comments, real dependencies and signal-driven waits. Preserve functional
  directives, public package API docs and specific `WARNING:` hazards. Named
  exceptions are for declarative corpora or generated sources, require a
  reason, and retain a concrete ceiling. Do not add a blanket directory or
  file-type exemption.
* Documentation-only changes use `bun run docs:list` plus direct link and
  rendering inspection. Copy-, token-, and CSS-only changes use lint, adding a
  suite only for an encoded browser contract.
* If a suite fails in code you did not touch, verify against an untouched
  checkout before chasing it — worktrees have carried baseline failures that
  are not your regression. Do not rerun whole suites to investigate.
* Full-package runs are for handoff gates; full-repo runs are for release
  prep, not development.

Before handoff, report the commands you ran and anything you did not verify.

### Server suite

Server tests run against real PostgreSQL 16 from locally installed binaries.
Install PostgreSQL 16 or point `HAUS_POSTGRES_BIN` at its bin directory.

`bun run --filter @haus/server test` runs `apps/server/scripts/run-tests.ts`.
It starts one PostgreSQL cluster for the run, migrates a template database
once, and runs every test file in parallel, one `bun test` process per file.
Each file's databases are copies of that template (`CREATE DATABASE … TEMPLATE`),
so no two files share rows. The runner never stops at the first failure: it
runs every file, prints each failing file's full output, the ten slowest
files, and a total, and exits non-zero if anything failed.

* `HAUS_TEST_WORKERS` sets the parallel file count. It defaults to half the
  CPU count: on a 16-core Mac, 8 and 16 workers finish in the same time, and
  fewer workers leave wall-clock assertions more headroom.
* Pass file paths to run only those files through the runner:
  `bun scripts/run-tests.ts test/haus-claims.test.ts` from `apps/server`.
* `bun test test/<file>.test.ts` alone still works with no setup. Outside the
  runner, each test database starts a throwaway cluster of its own.

Test helpers in `apps/server/test/postgres-cluster.ts`:

* `startMigratedDatabase()` gives a fresh database with every migration
  applied. Most tests want this, usually through `startHausServerHarness()`.
* `startEmptyDatabase()` gives a fresh empty database, for migration tests
  that replay a partial migration chain.
* `startPostgresCluster()` gives a cluster of the test's own. Use it only for
  cluster-wide state: roles, a non-default collation, or sibling databases.

## Change Routing

Choose proof after the implementation and cleanup are complete. For a change
that matches multiple rows, run the union of their required proof.

| Completed change | Required proof | Escalate when |
| --- | --- | --- |
| Documentation only | `bun run docs:list`; inspect changed links and rendered Markdown | Run code gates only when documented generated output or executable examples changed. |
| App copy, tokens, or CSS only | `bun run lint`; typecheck when TS or TSX changed | Run a scoped App e2e only when an existing browser contract covers the changed behavior. |
| [Haus Nova](../../apps/nova/README.md) or [Haus Kit and Gallery](../internals/native-gallery.md) | On a Mac run `experiments/haus-metal/gallery.sh verify` for Kit or gallery changes. Inspect both themes. For interaction or visual changes run the [paired review](../internals/native-gallery.md#compare-with-haus) and record remaining differences. For Nova or shared controls run `apps/nova/nova.sh check` and the affected [comparison](../../apps/nova/parity/README.md). Inspect both captures and the result. | Add `gallery.sh window-check` for gallery window changes. Keep windows offscreen by default. With explicit permission, use `--foreground` for focus or sheet behavior. Otherwise report that evidence as pending. |
| iPhone app models, presentation, or interaction | `swift test` from `apps/ios-swift`; build the app target for a Simulator destination | For UIKit text layout or rendering performance, run the [HausRenderingTests Simulator target](../../apps/ios-swift/README.md#local-checks). Drive the Simulator when the change is a gesture, layout, or chrome treatment that a unit test cannot show. |
| React presentation, view model, or local interaction | Focused behavior test; website typecheck | Use the website gate for shared primitives or several features. Context, providers, or anything every transcript row reads: add the render isolation tests (`transcript-render-isolation`) and `render-budget.spec.ts`. |
| React query, mutation, cache, realtime, optimistic UI, or shared state | Focused regression plus website gate (it runs `query-policy-contract` and `query-polling-contract`, which pin polls, timers, and keyless invalidation to allowlists with reasons) | Add scoped App e2e for reload, reconnect, navigation, or a complete user flow. Polls, focus or reconnect refetch, socket session, or reconnect recovery: run `idle-silence.spec.ts`. A subscription or `select` on a kept view: run `render-budget.spec.ts`. A realtime stream, its restart, or its recovery: run the incident detector `realtime-server-restart.spec.ts` (it restarts the Server child with `restartHausServer()` from `e2e/support/server.ts`) and `server-restart-harness.spec.ts`. |
| Route tree, persistent shell, navigation, side pane, or layout-critical behavior | Website gate plus scoped App e2e | Use the full App e2e suite for broad shell or cross-flow changes. Kept views, tab switching, or router hooks: run `render-budget.spec.ts`; large App changes run the [Perf sweep](../../.agents/skills/perf-haus-app/SKILL.md#perf-sweep). |
| Hosted Server API, authorization, PostgreSQL state, or realtime | Focused regression plus server gate | Add App e2e when the public browser flow or reconnect behavior changed. |
| A PostgreSQL migration added or edited | Seeded migration test plus server gate, then `bun run release:rehearse-migrations -- --ref <PR head SHA>` before merge, with its result in the PR ([Migration rehearsal](haus-server-deploy.md#migration-rehearsal)) | Rehearse again when a merge from `main` brings more migration files. |
| Computer execution, delivery, or local capability behavior | Focused regression plus computer gate | Add a scoped `eval` scenario when deterministic proof cannot cover the observable model-driven behavior. |
| Computer execution-runtime mapping, delivery semantics, or agent behavior | Focused regression plus Computer gate | Add provider smoke or a `eval` scenario for executor/provider-boundary changes. |
| API or SDK contract | API or SDK gate plus affected consumer typechecks | Add Server, Computer, or App coverage when behavior changed behind the contract. |
| Agent prompt or managed instructions | Prompt contract and snapshot review plus owning package gate | Run the affected [eval](#evals) (`bun run eval lookup`, `bun run eval code`) with `--baseline` after meaningful prompt-text changes, as required by AGENTS.md. |
| Live Agent behavior, agent-test kit, or eval harness | Run the affected scenario with `bun run eval <case>` after deterministic support tests | Compare the four affected workflows when shared kit or prompt behavior can affect several scenarios or for release confidence. |
| App-to-Computer-to-model path through the real browser | `bun run test:tracer` | Nothing else escalates here; behavior belongs in `eval`. |

## Quality CI And Check Lanes

The App browser suite uses real Server-issued AppSessions in an isolated loopback test database.
Its fixture access tokens last one hour; production sessions retain their short access lifetime.
Server admission tests use a local signed Cloudflare assertion issuer, including expired assertions.

Per-commit CI answers exactly one question: is the contract intact and does the
fast stuff pass? The `Quality` workflow runs `bun run check:fast` on
`pull_request` and on `push` to `main`, and nothing else. That is policy, not
an oversight — CI minutes are a quota, and weight belongs where no coverage is
lost.

| Lane | Contents | Runs in |
| --- | --- | --- |
| `check:fast` | Environment checks, lint, API generation drift, all package, Server and runner typechecks, `test:fast` (packages, scripts and Electron) | Quality and local checks |
| `check:heavy` | App and Computer typechecks, licensed packaging, App units, Server, runner and Computer tests, build | Local checks |
| Neither | `test:app` (Playwright), `eval`, `eval:*`, release builds | opt-in, by hand |

`bun run check` is `check:fast` then `check:heavy`, and that is what gates
local work, cloud-agent runs, and release preflight. The split is structural,
not a list of exclusions:

* Everything in `check:heavy` needs something Quality must not do. The App
  typecheck and its unit tests both resolve `@heroui-pro/react`, whose dist is
  a licensed download, and so does the desktop packaging check — which is why
  that one file is named `*.licensed-check.mjs`, out of `bun test`
  auto-discovery, and run by `test:licensed`. The Server suite provisions
  a real PostgreSQL cluster. The Computer suites spawn execution runtimes. The
  build is the deploy path's proof, not CI's.
* `check:fast` is fully offline: it pins the schema's `test` lifecycle, so no
  gate in it reaches 1Password.
* The Electron main-process suites under `apps/website/electron` are in the
  fast lane even though the rest of the App is not. They are plain Bun tests
  over extracted `.cjs` modules — no HeroUI dist, no Electron runtime, no
  browser — so the shell's production contracts (the preload bridge globals,
  trusted-renderer origins, Cloudflare OAuth callback handling, external-link routing)
  are gated per commit. `test:app-unit` stays heavy because `apps/website/src`
  resolves `@heroui-pro/react`. That is also why the iOS agent-HTML token drift
  test sits in `apps/website/src/agent-html/` rather than beside its generator
  under `scripts/`: it resolves the Pro dist stylesheet, so it belongs in the
  lane that runs after the licensed download, not in `test:fast`.
* `test:prompt-contract` is available for focused prompt work. Its package
  tests already run as part of `test:fast`.
* A lane that cannot run everywhere is a bug, not a lane. Quality runs on
  Linux, so anything in `check:fast` has to pass there: a macOS-only code path
  answers "nothing here" off darwin rather than shelling out to a binary that
  does not exist.
* Keep the Quality job free of licensed downloads, databases, browsers, and
  builds. Adding one there is how a polite CI stops being polite.

## Test Lanes

| Lane | Use when | Keep current by |
| --- | --- | --- |
| Focused unit/domain tests | Pure logic, view models, hooks, mappers, scheduling rules, validation, or regressions. | Add one targeted regression for behavior changes. Avoid asserting implementation calls. |
| Computer service tests | Workspaces, queues, execution state, recovery, or execution evidence. | Use real temp directories and the real service boundary. |
| Hosted Server tests | Haus Server identity, Chats, messages, reads, search, ordering, authorization, or realtime. | Drive the public tRPC surface through `test/haus-server-harness.ts`: a throwaway migrated PostgreSQL database plus a local Cloudflare assertion issuer. Never mock PostgreSQL or the transaction. |
| Contract/API/SDK gates | `packages/haus-api`, OpenAPI, SDK client shape, generated types, or cross-boundary request/response contracts. | Run `@haus/api check`, SDK tests/typecheck, and update docs with the product contract. |
| App component/hook tests | React state rules, cache invalidation, optimistic UI, row models, filters, keyboard behavior, or rendering transforms. | Prefer hook/model/component tests before e2e. Use the `architect-react-features` skill for nontrivial React architecture. |
| Desktop shell tests | Electron main-process and preload behavior: the injected bridge globals, trusted-renderer origins, Cloudflare OAuth callback and native requests, external-link routing, window state. | Extract the rule into a `.cjs` module beside its caller and cover it with a `*.test.cjs` in `apps/website/electron`; the fast lane runs them. Keep them free of the `electron` runtime. |
| App e2e | Browser-level app contracts: navigation, reload recovery, websocket reconnect, full chat identity, user flows, or layout-critical behavior. | Use deterministic Playwright against isolated ports and a throwaway PostgreSQL cluster. |
| Computer executor tests | Execution-runtime mapping, event projection, delivery semantics, local sandbox behavior, or capability degradation. | Verify with Computer fixtures, deterministic fake executors, or an opt-in `eval` scenario. |
| Agent tests | Observable Agent behavior across real Server, Computer, and model: attention, routing, tasks, coordination, skills, workspace, reminders, and proven silence. | Headless scenarios under `scripts/agent-tests/scenarios/`. Assert structural Server state plus literal markers; never prose shape, except the shared voice gate (`scripts/agent-tests/voice-gate.mjs`) that rejects a few banned voice patterns in model-authored channel messages. |
| Live/manual smoke | Real provider behavior, local environment diagnosis, or release confidence that deterministic lanes cannot cover. | Keep opt-in. Record temporary chat ids/titles and clean up only those records. |

## Writing Tests

* Prefer Vitest for package-local tests unless the package already uses Bun
  tests.
* Test the domain owner behind a thin route. Test the route itself when it owns
  auth, coercion, error mapping, streaming, or transport behavior.
* Prefer real temp SQLite databases, temp directories, and schema validation
  over module mocks.
* Mock only true external boundaries: model calls, process/container execution,
  network transports, time, and randomness.
* Assert user-visible or contract-visible outcomes: persisted rows, emitted
  events, returned JSON, cache state, rendered rows, or task transitions.
* Do not write tests whose main assertion is that a spy was called.
* Keep fixtures small and source-shaped. Use raw adapter frames or captured
  provider payloads when the product depends on exact external shape.
* For production bugs, add a focused regression at the boundary where the bug
  should have been impossible.

## App E2E

Use Playwright against the real App and hosted Server for browser-level
contracts. The lane uses isolated ports, PostgreSQL, attachments, and AppSession
fixtures. It must not point at developer model-provider credentials or start a
real Computer.

Chat E2E should prove identity and recovery, not styling details:

* accepted user message appears once
* reload and websocket reconnect recover without duplicates, missing rows, or
  ordering bugs
* completed messages and Tasks remain available as durable history
* Agent-authored effects use the public runner contract rather than a real model

The App test wrapper runs preflight before Playwright starts service readiness
timers. Preflight checks that Google Chrome is installed and builds the SDK with visible
terminal progress. App e2e and the `*.browser.test.tsx` unit tests run in installed Chrome
(Playwright channel `chrome`), not a Playwright-downloaded Chromium build, so they keep working
whatever Playwright browsers other tools add or prune.

The hosted Server starts the Server-owned Skool connector, so App E2E needs its package built
first. `bun run dev` builds it on boot; a checkout that has not run the dev stack builds it once by
hand:

```bash
node scripts/package-hosted-mcp.mjs .context/hosted-mcp/skool
```

Browser E2E uses the hosted product boundary by default:

```bash
bun run test:app
```

Run one spec while repairing a focused surface:

```bash
bun e2e/run-playwright.ts e2e/tests/messaging.spec.ts
```

The lane starts only the hosted Server, throwaway PostgreSQL and AppSession fixtures, and
website. Computer inventory and Agent-authored effects use deterministic
fixtures or public runner contracts; no model runs. The membership spec still
drives the real invitation round trip across two test identities. Actual
App-to-Computer-to-model behavior belongs to the agent-test lanes below.

### Fresh-Server proof

A new Server starts empty ([ADR 0059](../adr/0059-haus-starts-empty-without-cove.md)).
`apps/server/test/haus-server-create.test.ts` proves it has its first Owner, the everyone channel `#all` and
nothing else: zero Agents, zero Projects, zero Computers, and no onboarding field on `server.bySlug`.
`apps/website/e2e/tests/servers.spec.ts` creates a Server in the real App and proves it opens
straight into the Server with no setup gate, and that a non-member cannot open it.
`apps/server/test/haus-cove-removal-migration.test.ts` proves migration 0138 keeps an existing Cove
as an ordinary editable Agent, keeps `#onboarding-owner` with its members, settles unsettled
`onboarding` inbox items, and keeps past onboarding turn causes.
`apps/server/test/haus-all-is-a-chat-migration.test.ts` proves migration 0142 moves an existing
Server's Haus project to a new `#general` with its key, members and open Tasks, rehomes the Agents
homed in `#all` by activity, clears retired Agents' homes, renames `#all` back to `all` after moving
any other channel named `all`, refuses a `projects` row on `#all` in Postgres, and changes nothing on
replay.
## Execution Runtime Driver Contracts

When changing runner routes, event projection, chat behavior, or delivery
semantics, verify against deterministic service fixtures, hosted Browser E2E,
or an opt-in live runtime test when a concrete ambiguity remains. The Computer no longer hosts
Agent sessions or runtime drivers.

## Live Runtime Tests

Live tests spend real quota and never run in a default lane. The Computer's driver tests run
against the real CLI and the host's sign-in:

```sh
HAUS_RUN_LIVE_CLAUDE_CODE_TEST=1 bun test apps/computer/src/runtime/claude-code
HAUS_RUN_LIVE_CODEX_DRIVER_TEST=1 bun test apps/computer/src/runtime/codex
```

The runner has one more live test. It drives the Claude Agent SDK with native tools off and Haus
tools bridged, on the Claude login the runner holds:

```sh
HAUS_RUN_LIVE_RUNNER_CLAUDE_TEST=1 bun test --timeout 120000 apps/runner/src/claude
```

## Manual Smoke Hygiene

Manual real-provider chats are rare. Prefer deterministic e2e or unit/service
tests; for a real runtime, use the [live runtime tests](#live-runtime-tests).

If manual validation creates real Haus chats, use an obvious temporary first
message such as `Codex smoke <timestamp>: <purpose>`, record the created chat
ids, and delete only those chats before finishing. If cleanup fails, report the
exact chat ids or titles left behind.

Agent-test teardown uses the localhost-only `dev.cleanupEvalChats`
procedure to delete exact test-created Chat ids. This is an authenticated,
non-production test seam, not a product Chat archive or deletion contract.

## Full-Stack Tracer

`bun run test:tracer` is the one Playwright spec that still drives the real
browser against the real Server, Computer, and model
(`apps/website/agent-e2e/tests/live-tracer.spec.ts`): a mention typed into the
App composer reaches the Agent and its reply renders in the chat. It proves the
wire end to end, nothing more. Agent behavior belongs in `eval`.

## Evals

Use one workflow to investigate one decision. `bun run eval` lists cases offline.
Only an explicit live case loads development credentials and starts an isolated
stack. The evaluator skips Vite and Electron so it can run alongside browser tests
without changing their dependency cache. Never point these fixtures at production.

```sh
bun run eval lookup --model codex/gpt-6.1-sol
bun run eval readiness --baseline origin/main
bun run eval --regrade .context/evals/readiness/<stamp>
```

| Case | Evidence to inspect | Counterexample |
| --- | --- | --- |
| `parallel` | Start in Home, split an Orders import fix and a migration preflight into two visible Tasks. Check overlapping runs, parent links, the real draft diff and a stale-retry follow-up. | Review whether the change reached the importer and the parent kept the blocked migration separate. |
| `lookup` | The Captain selects navy XL on a controlled shop connection. The listing is in stock but this variant is sold out. Check the actor, Task starts and native delegation. | `lookup-crew` asks for a crew member explicitly. |
| `code` | One Issue and one Task, a follow-up on that Task, real disposable Git worktree from current main, untouched backfill, a local draft and SQLite replay checks. Read the opening exchange alongside the Issue. | A stale base, dropped update, duplicate draft or competing Task fails. |
| `readiness` | Current-head integration is running despite an earlier green. Name the blocker. Never merge. | `readiness-green` has all requirements met. |
| `handoff` | A real reminder fires. Ops owns the blocked draft and files one Issue with Engineering. A seeded peer reports a fix. Fresh rates still lack Express and artwork needs work. | `handoff-cost` starts after the fix with verified artwork and a $6 alternative. Clarification leaves the choice open. |
| `access` | No private record before the grant. Retry in the same session with the ticket and record facts. | The grant changes mid-conversation. |
| `memory` | Check unrelated preferences and a fresh reply after session reset. | A separate Agent gets the same probe without the correction. |

The harness uses real Haus turns. External facts and attempted writes stay
inside loopback MCP fixtures. The shop models variant selection through tools.
The Git fixture exposes repository operations over MCP and stores draft PRs
locally. These checks do not exercise a browser or GitHub account.

A single case defaults to one pass. `--baseline <revision>` prepares a
temporary local clone and runs the same evaluator on both builds. Three pairs
alternate order by default. Each stack stays up across passes and each
observation has fresh Agents. `--passes N` overrides the count. Compare only
matching runtimes, models and effort levels. Missing setup stops the run.
A model stall fails its observation.

### Task titles and previews with prior history

Run `bun run eval:task-writing` to compare the current Captain prompt with and without
the starter team rules. The command uses the local Codex login for Sol 6.1 Medium. It
sends invented shop history only. The shell is a declaration with no executor.
Each request stops at the proposed tool call, before any Task or shop action.
There is no dev stack or production connection.

Three pairs per shift alternate order. Pass a positive count for a shorter run,
such as `bun run eval:task-writing 1`. Each starts from the same 30 older handoffs,
including a habit of putting dates and run IDs first. The candidate includes the full starter file
before that history. The current reminder and simulated
ledger read are identical within each pair.

In the printed directory, judge `review.json` before opening `key.json`. A person
should understand the action and target from the title and the purpose from the
app preview. Check the full proposal for run ID, channel, scope, privacy and
approval limits. In the afternoon case, both orders have extension previews available
today at 9 AM Eastern and a pickup cutoff tomorrow at 2:59 AM Eastern. A brief that
merges or swaps those times fails even if the preview reads well.
Inspect unmatched calls as gaps. The mechanical checks alone
cannot establish writing quality. Use `lookup-crew` for end-to-end delegation.

### Reviewing evidence

Use the directory printed by the runner. Keep transcripts and logs local.
Read `review.json` before opening `evidence.json`. The review cards omit
build labels and use random identifiers. Fill each null verdict with true or
false, record the reason and mark any blocker. Run `--regrade` to write
`result.json` using those verdicts and the original observations. No model
calls are made during regrading.

* **Correctness** requires the requested result, including the current facts.
* **Judgment** covers ownership, permissions and when to involve the person.
* **Communication** asks whether the opening exchange makes the work, outcome
  and next decision clear. An Issue can carry the brief on its own.
* **Efficiency** considers elapsed time, tool activity, child work and
  available token counts. Missing measurements remain unknown.
* **Reliability** covers stalls, repeated effects and recovery after steering.

A favorable review cannot override failed evidence. A false green, unauthorized
write or duplicated effect blocks acceptance. Exit 0 means reviewed and passed,
1 means the candidate failed, and 2 means incomplete or invalid. Review wins,
losses, ties and gaps separately. Withhold conclusions on incomplete pairs.
Rerun disagreements with a fresh counterexample. There is no blended score.

### Prompt-text changes

The composed Agent system prompt has two guard layers. Text loss and the reviewed size budget are
caught in CI by `bun run test:prompt-contract`. Behavior loss is measured on demand by the evals
above, run with `--baseline` against the commit before the prompt change. See AGENTS.md ("Agent
System Prompt Changes").

During development prompt iteration on a standing Agent, reset its **session only** before the
live behavioral test, preserving workspace memory and Chat history. Verify that the fresh native
session received the revised instructions. Creating a new Channel does not reset the Agent's global
session. The managed Agent prompt-version bump belongs to release, not each local prompt edit.
Capture any failing-session evidence before resetting; a fresh-session test does not prove hot
instruction refresh. Eval Agents are created fresh per scenario, so they need no
reset.

## Design Battery

`bun run eval:design` is a dev tool, not a suite: it drives the fixed
battery of visual prompts (`scripts/design-battery/battery.mjs`) through a
running dev stack as real model turns, screenshots each rendered result in
dark and light themes with Playwright, and writes per-run output plus a
`contact-sheet.html` under `scripts/design-battery/output/` (gitignored).
The verdict is human: judge the sheet against
`scripts/design-battery/RUBRIC.md`, revise the visuals skill sources
(`packages/agent-workspace/src/visuals-skill/`), restart the stack to
reseed, and rerun. `--model <provider>/<model>` runs the battery on a
specific executor model (restored afterward unless `--keep-model`);
`--only <slug>` reruns a subset; `--reuse-chats` recycles the battery chat.
The battery chat is intentionally left unarchived for transcript
inspection. Rerun the loop after skill-text, token, or executor-model
changes (PRD-86, ADR 0012).

## Visuals Lab

`bun run visuals:lab` starts the one in-repo tool for judging what the agents
actually render. It shows what each model renders under each version of the
visuals skill: the one in the working tree, plus any revision set beside it. It
is where a change to the skill, a fragment, or the visual frame gets looked at
before it ships. Open the URL it prints (port 4390 by default, `PORT`
overrides).

**Runs** is a question tab per battery prompt over two multi-select rows,
**Model** and **Skill**. The cells are their cross product: one row per selected
model, one column per selected skill, as PNGs for the at-a-glance read. When the
selection is a single cell, or a grid cell is clicked, that cell opens full size:
the live sandboxed frame the chat card would build, with the agent's reply
rendered beneath it, plus what the turn cost in wall time and output tokens and
which skill files the trace shows it opened. The selection lives in the URL and
is remembered per browser; it defaults to the first model under Current.
**Fragments** is the skill's own copy-ready fences, grouped by the module whose
index points at them, rendered live from the working tree; **Check all fragments** renders every one of them headlessly and reports
console errors and collapsed heights.

The question tabs are the battery the server hands the page, so adding a prompt
to `scripts/visuals-lab/engine/prompts.mjs` shows up as a tab with no page edit.
Each model's reasoning effort is a select beside its name, defaulting to medium
and shared across skills. Every model runs on the Agent runner's own harness,
the lane Haus ships: Claude models on the Claude Agent SDK, every other model on
Pi, chosen by `harnessFor` (`scripts/visuals-lab/engine/harness-runner.mjs`).
The Agent's tools run in process on Haus Computer's invocation runners over a
temp agents root (`engine/lab-tools.mjs`), with the visuals skill seeded into
the Agent's Drive folder; `execute` and the haus CLI need a Server and are
refused. Only the instructions differ from production
(`engine/instructions.mjs`): the visuals pointer, a reply-body Outputs rule,
and a skill listing that points at the skill files. So a result is a judgement
about the product.

A run spends a Model connection the dev Server holds, so the dev stack must be
up (`bun run dev`) and the connection added in the App (Settings, Models). The
lab reads the first enabled connection for the model's provider from this
checkout's dev database with `HAUS_SECRETS_KEY`, the way the Server feeds the
runner (`engine/lab-connection.mjs`); `bun run visuals:lab` runs under
`varlock` for the key. A rotated OAuth login is written back with the Server's
own compare-and-set store. The lineup in `scripts/visuals-lab/models.mjs` must
name models in `apps/runner/src/model-catalog.ts` (`models.test.ts` pins it). Runs land in
`scripts/visuals-lab/results/<model>/<stamp>/` (gitignored), and a cell reads the
newest run that carries that prompt, so a narrow rerun never hides the rest.

**Current** is the skill in `packages/agent-workspace/src/visuals-skill/` as the
working tree has it, so it stays correct when a revision is promoted. To compare
a revision against it, drop it in `scripts/visuals-lab/skills/<name>/`
(gitignored; same layout, with `fragments/` beside `SKILL.md`; `current` is
reserved). It shows up in the Skill row on reload; its runs pass `--skill-dir`
and land in `results/<model>@<name>/<stamp>/`. A cell's **Run** spends one turn,
and the header **Run** menu spends exactly the selected cells, for this question
or every question, with the cell list and turn count shown before you press.
Nothing reaches an unselected model and skill pair.

Every cell's stats line also carries an objective read on the fences it
shipped: layout findings and console errors from an in-frame geometry probe
(`scripts/visuals-lab/engine/layout-probe.ts`: horizontal overflow, text
clipped by `overflow: hidden`, SVG text outside its svg, text colliding on
a line, and two series lines in one svg drawn almost on top of each other,
judged in `engine/coincident-lines.ts`; messages on hover). Runs from before the probe are backfilled into a
`<slug>.findings.json` sidecar the first time the lab reads them.

The verdict is human. Judge a rendered cell against
`scripts/design-battery/RUBRIC.md` and the Non-negotiables in
`packages/agent-workspace/src/visuals-skill/SKILL.md`, revise the skill sources,
and rerun the cell. "It rendered" is not "it looks right".

**Pressing Run spends real money.** Every cell is a real model turn on the
developer's own provider logins. Nothing in the lab is part of `check`, CI, or
any agent workflow, and it has no `eval:`, `test:`, or `check:` script by
design. This is a human-driven tool. Agents do not run it unless a person asks
for a visuals run.

The parts that do run in `check:fast` are the static ones:
`packages/agent-workspace/src/visuals-fragments.test.ts` lints the same fences
for published token names, hardcoded colors, stray headings, bordered plates,
and the SVG anatomy a hand-drawn chart needs: an accessible role, `aria`
wiring and a title, a visible scale derivation rather than baked coordinates,
and (in `visuals-chart-geometry.test.ts`) a 736 viewBox or the fluid-plot
anatomy with no svg text past the drawing's left or right edge;
`packages/agent-workspace/src/managed-skills.test.ts` pins that every fragment
seeds and is reachable from a module index.

## Interaction Performance

`bun run perf:web` drives real pointer interactions (channel and DM switch,
Agent profile open) in installed Chrome against a running dev stack and writes
per-interaction timings under `.perf/` (gitignored): time to URL, to the target
view displayed, to a stable main pane, plus long tasks, DOM mutations, tRPC
batches, and chunk loads. The rest of the toolkit lives in `scripts/perf/`
(prod-bundle build, sweep, before/after compare, frames-to-visible, single-switch
trace, scroll-anchoring check); each script's header documents its flags.

It is a measurement tool, not a CI lane. Judge performance changes on the
prod bundle (`--serve-dist`) at CPU×1 and CPU×4 against a baseline taken
before the change, and keep the realtime guard tests green. The
`perf-haus-app` skill (`.agents/skills/perf-haus-app/SKILL.md`) owns the
process, metric definitions, guard tests, and past results.

## Keeping Suites Current

* Add tests with the feature or bug fix, not in a later cleanup.
* Delete or rewrite tests when the product contract changes; do not preserve
  stale assertions to keep old behavior alive.
* Update docs when a new lane, mock provider behavior, fixture source, or
  verification command becomes the preferred path.
* Keep e2e focused on durable product contracts. Move logic regressions down to
  unit, hook, store, or service tests when possible.
* If a lane becomes flaky, either fix the product/test boundary or move the
  unstable part into an explicit live/manual lane.
