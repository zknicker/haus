---
summary: What belongs in docs/features. User-facing capabilities, what a person sees and why, with contracts left to specs/ and implementation to the code.
read_when:
  - adding, renaming, merging, or deleting a feature doc
---

# Features

A feature doc says what a person sees and why. It points at the spec that owns the contract and at
the file that owns a value, instead of restating either. Architecture and ownership live in
[internals](../internals/). Run `bun run docs:list` for the current list and each doc's routing.

Memory, Wiki, cron automations, Threads, and the first task tracker were retired. Agents speak only
by sending messages ([ADR 0014](../adr/0014-cli-is-the-agents-only-output-channel.md)).
