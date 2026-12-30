# AGENTS.md

Haus is a collaboration product where people and Agents share durable chats.
[CONTEXT.md](CONTEXT.md) lists the terms that mislead.

Run `bun run docs:list` first. It is short, and says when to read each doc. If a doc and the code
disagree, trust the code and fix the doc in the same change.

## Before editing

- Use [design-principles](.agents/skills/design-principles/SKILL.md) for product or architecture tradeoffs.
- Use [project-goals](.agents/skills/project-goals/SKILL.md) before planning work or judging readiness.
- Use [empirical-research](.agents/skills/empirical-research/SKILL.md) to decide whether an idea is
  worth pursuing, test an assumption or diagnose a regression.
- Read all three for a substantial new feature. Skip them for a routine edit.

- Something looks odd, missing or inconsistent: check [decisions](docs/decisions.md) before fixing it.
- UI: [.design/guidelines.md](.design/guidelines.md). Look for an existing HeroUI component before
  writing CSS (`heroui-react-pro` skill, HeroUI Pro MCP).
- React structure, data flow or state: the `architect-react-features` skill.
- Any text an Agent reads: the `write-agent-text` skill, then `tune-agent-behavior`. Every sentence in
  `packages/agent-prompt/` changes every Agent.
- AI bugs or slowness, including a recording or a bare "debug this": the `debug-haus-ai` skill.
- Releases: the `release-haus` skill. Merging a release PR that publishes a Server target deploys
  production.

When the change is done, pick checks from
[Change routing](docs/operations/testing.md#change-routing). Report what you ran and what you did not.

## Where things run

- **Server** owns all collaboration state and every id.
- **Runner** (`apps/runner`) runs each Agent's loop beside the Server and composes its prompt.
- **Computer** is a person's machine. It runs Agents' tools and never calls a model.
- **App** holds cache, settings and presentation. It never invents Computer, session or routing ids.
- `packages/haus-api` holds the contracts they share. Change it directly.

## Rules the code doesn't show

- No compatibility branches, fallbacks for old shapes, or extension points for later.
- When a record lacks a required id, timestamp, file or actor, fail or mark it degraded. Never invent
  the value.
- Schema changes are migrations. `apps/server/src/postgres/bootstrap.ts` only sets up fresh databases.
- Keep showing Server data while a Computer is offline. Gate a feature on the Computer state the
  Server reports, not on local guesses.
- Optimistic chat rows stay in the App and never patch durable history.
- When a dependency misbehaves, reproduce it there and check upstream. Prefer an upgrade or a small
  tested patch to rebuilding it ([patches](docs/operations/dependency-patches.md)).
- When you find a trap the code doesn't show, add a lint rule or a test that catches it. Write it down
  only if neither can.
- Never add a `.env`. `.env.schema` is the contract and 1Password holds the values
  ([environment](docs/operations/environment.md)).

## Agent tooling

- Work is tracked in Haus: [issues and tasks](docs/agents/issue-tracker.md).
- Cloud sessions: [setup](docs/operations/development.md#linux-and-cloud-sessions).

## Docs

Write a doc only for what the code cannot show: a reason, a trap, or production and vendor facts. Put
it in an existing file. No ADRs, specs, plans or feature descriptions.
