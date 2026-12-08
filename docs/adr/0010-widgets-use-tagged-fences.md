---
status: accepted
summary: Agents render app UI by writing tagged code fences in a message. Two fences exist, `visual` for inline sandboxed HTML or SVG and `page` for a durable Drive HTML file; the closed widget catalog and json-render specs are retired.
read_when:
  - changing fence parsing, fence kinds, or rendered assistant UI
  - considering a generative UI library, a component catalog, or model-authored layout primitives
  - touching legacy stored widget activity or its fallback rendering
---

# ADR 0010: Widgets Use Tagged Fences

## Context

Haus first rendered assistant UI as json-render specs and then as a closed catalog of widgets
(tables, charts, calendars) with typed props. The json-render catalog prompt cost about 3.9k
tokens per turn and taught JSON Patch mechanics the catalog barely used. The widget catalog then
capped what an Agent could draw at what someone had built a component for.

## Decision

An Agent renders UI by writing a fenced code block whose language names the kind. Two kinds
exist:

- ```` ```visual ````: bespoke HTML or SVG, rendered inline in the transcript in a sandboxed iframe
  with an opaque origin.
- ```` ```page ````: a durable self-contained HTML file in the Agent's Drive area, shown as a card
  in chat.

The fence body is the durable artifact. The App owns the frame, the sandbox, and the theme
tokens. There is no component catalog, no json-render spec, and no generic render DSL. What the
Agent draws inside a fence is taught by the `visuals` skill
([ADR 0012](0012-design-guidance-is-skill-carried.md)).

Catalog widgets stored before the retirement replay as fallback-text cards. Nothing emits new
ones.

## Consequences

- The system prompt carries a short pointer, not per-widget signatures.
- A new kind of output is a new fence kind with its own renderer, not a new catalog entry.
- [Agent-authored HTML](../internals/agent-html.md) is the current contract.
