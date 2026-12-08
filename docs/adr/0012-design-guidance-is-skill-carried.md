---
status: accepted
summary: One seeded `visuals` skill carries all rendering and design guidance for visual and page fences; the system prompt keeps a short pointer to it.
read_when:
  - changing the visuals skill or fence guidance
  - changing the agent system prompt's Visuals section or prompt budgets
  - tuning generated-visual quality or running the design battery
---

# ADR 0012: Design Guidance Is Skill-Carried

## Context

The composed prompt once carried a Visuals section, per-widget signatures, and routing to three
design skills: about 4.3k always-on characters per turn, split across four places, with mediocre
output. Kimi ships strong inline generative UI with the inverse shape: a few prompt lines and one
rich skill. Frontier models follow a hard "read the skill before rendering" pointer reliably.

## Decision

One seeded `visuals` skill owns everything Agents render: when to render, fence grammar, and the
design system with its references and icon assets. Its sources are markdown files under
`packages/agent-workspace/src/visuals-skill/`, inlined at build time, so `bun run eval:design`
edits markdown and reseeds.

The system prompt keeps a short pointer: the surfaces exist, the skill is a required read before
any fence, and raw markup never appears in plain reply text. MCP connections document their own
tools instead of adding rendering guidance to the shared prompt.

## Consequences

- Design guidance can grow without prompt-budget fights.
- An Agent that skips the skill read has no fence contract in context. The design battery
  surfaces a model that does not comply.
