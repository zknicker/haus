---
summary: Where docs live, their routed front matter, product language, and how a doc changes with behavior.
read_when:
  - adding docs, reorganizing docs, or changing documentation style
  - turning implementation notes, specs, or decisions into docs
---

# Docs policy

Haus docs describe product contracts and the judgment code cannot hold.
[Quality strategy](operations/quality-strategy.md#docs) decides what belongs in a doc at all.

## Where docs live

- `docs/features/`: user-facing capabilities.
- `docs/api/`: API and SDK contracts.
- `docs/internals/`: architecture, ownership, data model, and frontend structure.
- `docs/operations/`: development, testing, releases, and deployment.
- `docs/adr/`: accepted decisions.
- `specs/`: detailed product contracts.

Every routed doc starts with frontmatter that `bun run docs:list` reads:

```yaml
---
summary: One sentence.
read_when:
  - concrete trigger
---
```

`bun run lint` holds it to one sentence of at most 120 characters and at most 3 hints of 80.

## Language

Use the product nouns `CONTEXT.md` defines, such as Chat, Channel, DM, Task, Issue, Agent,
session, turn, Computer, runner, model connection, Skill, Drive, and Memory. Do not name a feature
page after an implementation layer such as frontend, server, or adapter.

Write plain technical prose: short sentences, real file and symbol names, no em dashes, no filler.

## Changing behavior

State current behavior in the present tense. Keep no migration diaries or future-tense notes; a
retired idea belongs in an ADR with its status.

When behavior changes:

1. Update the spec or doc that owns the contract.
2. Update `read_when` if routing should change.
3. Remove stale implementation names instead of keeping aliases.
