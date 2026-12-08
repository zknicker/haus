# AGENTS.md

Haus guidance for coding agents. It holds only judgment no tool enforces.
[Quality strategy](docs/operations/quality-strategy.md) decides where every other rule lives, and
lint, types, and tests hold the rest.

## Start here

- Work in this worktree. Do not open sibling checkouts unless asked.
- Run `bun run docs:list` at task start and read the docs whose `read_when` hints match the work.
  `CONTEXT.md` defines the product nouns; `docs/adr/` holds the decisions.
- Prefer docs and source over memory. When a doc and the code disagree, the code wins: fix the doc
  in the same change.
- Keep changes small. Preserve user and parallel-agent work.
- If requirements are unclear, update the relevant spec and ask.

## Ownership

| Surface | Owns |
| --- | --- |
| Haus Server (`apps/server`) | Canonical collaboration state: identity, authorization, chats, messages, Tasks, Issues, Drive, model connections, and every routing id |
| Runner (`apps/runner`) | Each Agent's loop beside the Server: harness sessions, turns, prompt composition, and the `haus` CLI |
| Haus Computer (`apps/computer`) | A machine's tool invocations, the `drive/` folder, repo folders, and browser and desktop access |
| Haus App (`apps/website`) | Presentation, Electron shell, app cache, settings, and optimistic UI |
| `packages/haus-api` | First-party contracts across those boundaries. Change it directly for a cross-boundary change. |

- Delivery to an Agent flows Server, then runner, then the Agent's session. App and external
  clients never invent runner, Computer, or session ids.
- If a record lacks a required stable id, timestamp, file, or actor, fail the mapping or mark the
  capability degraded. Never invent the value.
- Preserve participant source labels as observed. Never merge participants by display name.
- Schema changes go in checked-in PostgreSQL migrations. `apps/server/src/postgres/bootstrap.ts`
  is fresh-schema setup only.

## Code judgment

- Build types and contracts before implementation.
- Prefer the simplest end-to-end change. Add no extension points, compatibility branches, or
  normalization paths that nothing needs today.
- Promote code to a top-level domain area once it is a product concept; do not wait for a second
  caller.
- Name things with product nouns, not `provider`, `manager`, `helper`, or `data`.
- Write Haus in product prose. Keep literal `haus` identifiers (packages, env vars, API fields,
  paths, wire names) until a contract migration renames them. Describe engine abilities as the
  Agent's own; say "agent engine" only on technical surfaces.
- Keep API procedures thin: validate, call product logic, return a narrow result. Put external
  systems behind adapters.
- Events notify and React Query owns state. One subscription per event type
  ([realtime events](specs/realtime-events.md)).
- Secrets live in 1Password behind `.env.schema`, never a `.env` file
  ([environment](docs/operations/environment.md)).

## Haus App UI

- Before React changes, use the `architect-react-features` skill and read
  `docs/internals/react.md`. Add `vercel-composition-patterns` when you change component APIs,
  providers, context, or shared state. Apply both audits again to the finished diff.
- The App is sync-first: render the best Server data while a Computer is offline. Gate
  Computer-dependent features on Server-reported Computer state, never on local probes, and keep
  connection state in a focused hook, not a full-page gate.
- Keep high-churn runtime state out of shared synced records. Keep optimistic chat rows app-local.
- The UI kit is HeroUI v3 (`@heroui/react`, `@heroui-pro/react`), used stock.
  `.design/guidelines.md` and `apps/website/src/styles/default-theme.css` are the design system
  and the source of truth; the saved HeroUI Pro design system is stale. The guidelines carry the
  customization ladder, radius tiers, and focus rules.
- Before building or reshaping UI, use the `heroui-react-pro` and `heroui-pro-design-taste`
  skills and the HeroUI Pro MCP. A mismatch you are about to fix with CSS is often a component you
  have not found yet.
- When a dependency misbehaves, reproduce it at the dependency boundary and check upstream first.
  Prefer an upgrade or a bounded patch ([dependency patches](docs/operations/dependency-patches.md))
  over reimplementing it.
- For motion, follow [Fluid Functionalism](https://www.fluidfunctionalism.com/docs/motion).

## Agent execution

For AI bugs or performance problems, start with `.agents/skills/debug-haus-ai/SKILL.md`, even when
the report is only a recording or "fix these bugs." Pure visual bugs follow the App UI workflow.
Claude Code, Codex, and Grok Build are model families on the runner, never "Haus Runtime".

## Agent system prompt changes

`packages/agent-prompt` composes the prompt every Agent reads, so every sentence changes every
Agent.

- Write Agent-facing text (prompt, Task prompt, Manual, CLI help and receipts, inbox text) with
  `.agents/skills/write-agent-text/SKILL.md`.
- `managed-instructions.test.ts` caps the Captain prompt's size and
  `task-session-instructions.test.ts` the Task prompt's. Raise a cap to the measured render with a
  one-line reason in the PR when you add text; lower it when the prompt shrinks. Never trim other
  text to make room.
- Prove a behavior change with a baseline eval through `.agents/skills/tune-agent-behavior/SKILL.md`
  and run `bun test packages/agent-prompt`. Never weaken a requirement to pass a test. Name a
  capability removal to the operator.

## Verification

Route proof through [Testing](docs/operations/testing.md#change-routing): the smallest lane that
can fail, combined across boundaries, and report proof and gaps.

## Workflow skills

- Issues live in Haus Issues (`haus issue`): [issue tracker](docs/agents/issue-tracker.md) and
  [triage labels](docs/agents/triage-labels.md).
- Domain vocabulary: [domain docs](docs/agents/domain.md).
- Releases: `.agents/skills/release-haus/SKILL.md`. Merging a release PR that publishes a Server
  target deploys production.

## Cloud agents

Set up or repair the fleet cloud-agent contract with the `zknicker/agents` `cloud-agent-setup`
skill. `.agents/cloud/bootstrap.sh` is a byte copy of the fleet script: never edit it here. See
[Linux and cloud sessions](docs/operations/development.md#linux-and-cloud-sessions).
