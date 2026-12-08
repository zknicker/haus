---
summary: The App and iPhone app say Captain, Project, and Device in visible copy, while code keeps the backend nouns.
read_when:
  - writing user-visible copy in the Haus App or iPhone app
  - deciding whether a doc uses the UI name or the backend noun
status: accepted
---

# ADR 0058: The UI Uses Capy Names

## Context

Capy is the product reference for Haus, and people moving between them should meet the same
words. Renaming the backend, contracts, and Agent-facing text would churn every layer for no
behavior change.

## Decision

- **UI names.** The desktop and web App and the iPhone app show these names in every
  user-visible string:

  | UI name | Backend noun |
  | --- | --- |
  | Captain | Agent |
  | Project | channel |
  | Device | Computer |
  | Machine | `computerId` on an Agent or Task |
  | Task | task (never "thread") |
  | Issue | issue, with its code (GEN-12) |
  | Captain chat | `captain` chat |
  | Crew | a Captain's Tasks |

- **Casing.** Captain is capitalized. Project and device follow sentence case ("New project",
  "Remove device"). "DM" stays "DM" for person-to-person DMs.
- **Machine labels.** The action is "Change machine." The UI never says "home" for a Device. The
  Device page lists "Captains using this device by default," a Shared switch, and one computer use
  switch.
- **Everything else keeps its name:** the backend, API fields, routes, wire names, package names,
  env vars, every identifier and file, and Agent-facing text (the prompt, the Manual, CLI
  receipts, inbox notices).
- **Strings that name something else keep their words:** "Haus Computer" is the installed
  service and `haus-computer` its CLI, "sub-agent" is a runtime's delegated agent, and "Computer
  Use" is a tool name.

## Consequences

- Docs and specs keep backend nouns wherever they describe contracts, storage, APIs, or Agent
  behavior. A doc uses a UI name only when it quotes a UI label.
- [CONTEXT.md](../../CONTEXT.md) maps each UI name to its backend noun.
- Tests assert the UI names; test names and fixtures keep backend nouns.
