---
summary: The Haus quality bar. Where each kind of rule lives (shape, types, lint, tests, runtime, docs, agent text), what a test must prove, which tests and comments we never write, and how exemption lists only shrink.
read_when:
  - writing, keeping, or deleting a test
  - adding a convention, lint rule, or exemption
  - writing a comment, a doc, an AGENTS.md line, or a skill
  - reviewing a diff for quality, or auditing tests or docs
---

# Quality strategy

Agents take the shortest path, so the shortest path has to be the correct one. Every rule in
this repo lives in the cheapest layer that can enforce it. Prose is the last resort.

## Pick the layer

Put a rule in the first layer that can hold it. A layer further down is more expensive per
change and easier to ignore.

| Layer | Holds | Haus mechanism |
| --- | --- | --- |
| Shape | One obvious way to do each thing | Product-noun modules, deleted legacy paths, directory boundaries between Server, App, Computer, runner, and packages |
| Types | States that cannot exist, variants that must be handled | Discriminated unions, `never` exhaustiveness, parsing at boundaries, types derived from the owning schema |
| Lint | Conventions and banned patterns | Oxlint with the landmines preset and `scripts/lint/haus-rules`, run by `bun run lint` in CI |
| Tests | Behavior on examples | Integration through the public surface, recorded-traffic replay, a few end-to-end flows |
| Runtime | What happens in production | Assertions at boundaries, OpenTelemetry traces, structured turn evidence |
| Docs and agent text | Judgment no tool can make | Specs, ADRs, operations how-tos, a short AGENTS.md, skills proven by eval |

CI runs only `bun run check:fast`. Lint and `typecheck:fast` are therefore how a rule reaches
CI. A rule that only lives in a heavy test lane or in prose is not enforced on every commit.

## Shape and types

- Keep one way to do each thing. When a new API replaces an old one, migrate the callers and
  delete the old API in the same change.
- Delete dead code. An agent copies whatever pattern it finds.
- Parse external data at the boundary (tRPC input, Computer frames, SDK messages, env, files)
  and trust the types inside.
- A switch over an external union ends in a `never` check, so a new variant fails
  `typecheck:fast` instead of falling into a silent default.
- Derive types from the schema that owns the shape (`@haus/api`, Drizzle, the SDK's `.d.ts`).
  Do not hand-roll a parallel type.

## Lint

- A convention that a tool can check is a lint rule, not a sentence in a doc and not a test
  that greps source. Repo rules live in `scripts/lint/haus-rules/`, each with a `.cases.mjs`
  file of valid and invalid cases.
- A lint message names the root cause and the supported path, so the agent fixes the cause
  instead of working around the rule.
- Old violations sit in `scripts/lint/grandfathered.json` as per-file counts, never a rule turned
  off for a file. `bun scripts/lint/grandfather.ts --check` is the lint gate: a new violation in a
  listed file fails, and so does a stale count higher than the file's violations.
- The list only shrinks. `bun scripts/lint/grandfather.ts` lowers counts and drops clean files.
- Adopt a new rule with `bun scripts/lint/grandfather.ts --adopt <rule>`, then burn the list down.

## Tests

A test calls the code the way its users do and asserts the exact result they see. Delete or
rewrite any test that would still pass if every imported function returned `undefined`.

Write these:

- Server behavior through `test/haus-server-harness.ts` against real PostgreSQL.
- Computer behavior against real temp directories and the real service boundary.
- Runner normalizers fed recorded SDK and Pi traffic from `fixtures/`, with the event-order
  rules asserted on every replay.
- React hooks, view models, and components through their public props and rendered output.
- A few App e2e flows for what only a browser can show: reload, reconnect, navigation.
- Relation checks across two sources of truth, such as CLI commands against Manual references.

Never write these, and delete them on sight:

- Tests that restate a constant, config default, token value, prompt sentence, or YAML line.
- Tests that read source files and assert strings. Make that check a lint rule.
- Loose assertions: `toBeDefined`, `toBeTruthy`, `not.toThrow`, `toBeGreaterThan(0)`.
- Tests whose main assertion is that a spy or mock was called.
- Expected values computed by the code under test.
- Test doubles of anything we can run: PostgreSQL, the file system, our own modules.
- Fixed sleeps, retries, or raised timeouts. Await the operation or a signal.
- A unit test that repeats what an integration test over the same path already proves.

Prefer no new test over a bad test. A test that needs brittle mocks, timing, or broad fixture
churn costs more than the bug it guards.

Agent behavior is proven by evals and `test:agents` scenarios, not by asserting prompt text.
The two prompt size caps in `packages/agent-prompt` stay as a review ratchet; no other size
budgets.

## Speed

Every lane is fast enough to run while coding. Agents run the lanes for the code they touched
during work, and the full `bun run check` once at the end. See [Testing](testing.md#change-routing)
for which lane proves which change.

## Comments

No comments. Code says what it does, the PR says why it changed. The exceptions:

- A single-line `// WARNING:` for a recurring trap caused by something we cannot change.
- TSDoc on an exported package API.
- A link to an upstream issue for a dependency quirk.

A comment that says "do not change this" becomes a type, a lint rule, or a test, and the
comment goes.

## Docs

Docs hold what code cannot: product contracts (`specs/`), decisions (`docs/adr/`), user-facing
features, and operations how-tos. A doc never restates code. When auditing a doc, sort each
claim:

- Restates code or types: delete it.
- Mechanically enforceable: turn it into a type, lint rule, or test, then delete the prose.
- Judgment no tool can make: keep it, short.

When docs and code disagree, the code wins and the doc is fixed in the same change.

## Agent text

AGENTS.md and the skills under `.agents/skills/` hold only judgment no tool can enforce. A
recurring correction becomes a lint rule or type, not another line. The Haus Agent prompt has
its own rules: see AGENTS.md "Agent System Prompt Changes".

## Proof

The proof is the real artifact. Drive the App, the desktop shell, or the iPhone app the way a
person does and capture what they would see. A green CI run is not proof that a change works.
