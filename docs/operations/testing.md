---
summary: Which check proves which change, how the suites work, and how to run evals and the visuals tools.
read_when:
  - choosing how to verify a finished change
  - adding tests, a lint rule or a CI step
  - running or judging an Agent eval, the visuals lab or a live model test
---

# Testing

Finish the change, then run the smallest check that could fail. Test earlier only to reproduce a bug,
to do TDD, or as a checkpoint in long or risky work.

## Change routing

If a change matches several rows, run all of their checks.

| Change | Run | Also |
| --- | --- | --- |
| Docs only | `bun run docs:list`, and check the links | |
| App copy, tokens or CSS | `bun run lint`, plus typecheck for TS | |
| iPhone | `swift test` in `apps/ios-swift`, and build for Simulator | Text layout or rendering: the `HausRenderingTests` target. Gestures, layout or chrome: drive the Simulator |
| React view or local interaction | A focused test and website typecheck | Shared parts: the website gate. Anything every transcript row reads: `transcript-render-isolation` and `render-budget.spec.ts` |
| React query, cache, realtime or optimistic state | A focused test and the website gate | Polling or refetch: `idle-silence.spec.ts`. A stream or its recovery: `realtime-server-restart.spec.ts` |
| Routes, shell, navigation or layout | Website gate | Kept views or chat switching: `render-budget.spec.ts`. Large App changes: the `perf-haus-app` skill |
| Server API, access, data or realtime | A focused test and the server gate | |
| A PostgreSQL migration | A seeded migration test and the server gate | [Rehearse it](haus-server-deploy.md#migration-rehearsal) before merging, and put the result in the PR |
| Runner, models, delivery or tools | A focused test and the runner gate | The Computer gate if tools or installs changed. A live test or eval if fixtures cannot settle it |
| Computer | A focused test and the computer gate | |
| `haus-api` or SDK | `@haus/api check` or the SDK gate, and typecheck every consumer | If a Swift sample changed: `swift test --filter ServerContractTests` in `apps/ios-swift`, which CI does not run |
| Agent CLI | `@haus/agent-cli` gate, the runner's `src/haus` tests and Computer typecheck | |
| Text an Agent reads | `bun run test:prompt-contract` and the owning package's gate | An [eval](#evals) with `--baseline` when the meaning changed |

A **gate** is one package's tests and typecheck:

```sh
bun run --filter @haus/<package> test
bun run --filter @haus/<package> typecheck
```

If a change shows in the App, use it in a real browser before you finish. That is the test: do not add
a browser spec for it.

Every code change also runs `bun run lint` (`lint:fix` to fix). If something you did not touch fails,
check it on a clean checkout before chasing it. Say what you ran and what you did not.

## CI

Quality runs only `bun run check:fast`. Keep it free of licensed downloads, databases, browsers and
builds: CI minutes are limited. `check:heavy` has the rest and runs locally. `check` runs both.

Our own lint rules live in `scripts/lint/haus-rules`, each with valid and invalid cases. Lint bans
comments except `WARNING:` and public API docs. Exceptions are named files with a reason, never a
folder.

## Suites

- **Server** tests use real PostgreSQL 16 and never mock it. Run one file with
  `bun test test/<file>.test.ts` in `apps/server`. Use `startMigratedDatabase()` unless you need an
  empty database or a cluster of your own.
- **App e2e** keeps only what is slow or hard to see by hand: messaging, scroll, live turns, restart
  recovery, render and network budgets, and proof for our dependency patches. It is
  `bun run test:app`; one spec is `bun e2e/run-playwright.ts e2e/tests/<name>.spec.ts`
  in `apps/website`. It uses installed Chrome and no model. If the dev stack never ran in this
  checkout, first run `node scripts/package-hosted-mcp.mjs .context/hosted-mcp/skool`.
- **`bun run test:tracer`** proves one message from the real App to a real model and back.
- Mock only what is outside Haus: models, processes, the network, time. Do not assert that a spy was
  called. Test a production bug where it should have been impossible.

## Anything that spends money

Live tests, evals, the design battery and the visuals lab run real models on the developer's logins.
None is in CI. Run the visuals lab only when a person asks for it.

```sh
HAUS_RUN_LIVE_RUNNER_CLAUDE_TEST=1 bun test --timeout 120000 apps/runner/src/claude
```

If you make chats by hand, name them `Codex smoke <time>: <purpose>` and delete only those.

### Evals

`bun run eval` lists the cases for free. Naming one runs it against an isolated stack, never
production.

```sh
bun run eval lookup
bun run eval readiness --baseline origin/main
bun run eval --regrade .context/evals/readiness/<stamp>
```

- `--baseline` compares two builds in alternating pairs. Compare only the same model and effort.
- Judge `review.json` before opening `evidence.json`, then `--regrade`. The first one hides which
  build is which.
- Never pass a run with a false green, an unauthorized write or a duplicated effect, however well it
  reads. Do not conclude anything from incomplete pairs.
- `bun run eval:task-writing` compares Task titles and previews with and without the team rule. Add
  `--baseline <rev>` to compare Captain prompts instead, including the brief for an approved send.
  Judge its `review.json` before `key.json`.
- A new channel does not reset an Agent's session. Reset the session before testing a prompt change on
  a standing Agent, and save any evidence first.

### Visuals lab

`bun run visuals:lab` shows what each model draws with each version of the visuals skill. It needs the
dev stack running and a model connection. **Current** is the working tree; put another version in
`scripts/visuals-lab/skills/<name>/` to compare. `bun run eval:design` runs a fixed set of prompts into
a contact sheet.

A person judges both against `scripts/design-battery/RUBRIC.md`. "It rendered" is not "it looks
right".

## Performance

`bun run perf:web` times real interactions. Judge changes on the production bundle (`--serve-dist`)
against a baseline taken first. The `perf-haus-app` skill owns the method.
