---
summary: An inline visual is a transparent block capped at 46rem and aligned with the prose, with no host card around it. The conversation is the container. The page fence keeps its card.
read_when:
  - changing the inline visual frame, its width, or its sandbox base styles
  - changing what the visuals skill teaches about cards, tiles, and plates
status: accepted
---

# ADR 0031: Visuals Render Inline, Not Carded

## Context

Visuals used to render inside a bordered full-width card. A visual read as an object dropped into
the chat rather than part of the reply, every tile the model drew became a card in a card, and
full width broke the shared column with the prose. Claude's own widget container is transparent,
borderless, and held to the prose column.

## Decision

- **The host draws no shell.** A visual is a plain block capped at 46rem with a transparent
  iframe, left-aligned with the text above it. The sandbox document has a transparent background
  and only vertical inset, so its left edge aligns with the prose.
- **The conversation is the container.** Tiles and plates sit on the page as
  `--surface-secondary` at `--radius` with no border. A bordered `--surface` card is drawn only for
  a bounded object, such as a record or a receipt, never as a wrapper.
- **The `page` fence keeps its card,** because a page link is a bounded object.
- iOS and the visuals lab mirror the web frame, so a lab render shows what the transcript shows.

## Consequences

- The visuals skill teaches "the conversation is the container."
- Visuals sit on `--background`. A model that wants a surface draws a plate.
- A visual is narrower than the prose around it. If that reads wrong, cap the reply column rather
  than widening visuals.
- Historical visuals re-render under the new frame. The fence body is the durable artifact; the
  frame never was.
