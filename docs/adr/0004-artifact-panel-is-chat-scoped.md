---
status: accepted
summary: The web Artifact Panel opens beside a chat and shows targets from that chat; on desktop the same targets open as tabs instead.
read_when:
  - changing Artifact Panel scope, linked output opening, or chat-side inspection surfaces
---

# ADR 0004: The Artifact Panel Is Chat-Scoped

## Context

A chat produces and references outputs: artifacts, Drive files, and files in a Captain's
workspace. People want to inspect them without leaving the conversation that produced them.

## Decision

On the web App, the Artifact Panel opens beside the chat and shows panes for the active chat's
targets. It can also browse the Captain's workspace from the panel. It is not a global artifact
library.

On desktop, a target opens as its own tab, scoped to the Server, and the panel does not appear
([ADR 0039](0039-desktop-tabs-are-equal-pages.md)).

## Consequences

- The open action stays grounded in the conversation that produced the target.
- A Server-wide browsing surface is Drive, not the panel.
