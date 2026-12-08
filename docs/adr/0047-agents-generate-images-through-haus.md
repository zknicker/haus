---
summary: Agents generate images through `haus image`, a Server-owned curated multi-provider capability on the Server Owner's keys. Each generation is a standalone record that Messages link to, started detached from any chat. Avatar generation is a separate Server-owned service. Runtime-native image tools stay allowed.
read_when:
  - adding or changing `haus image`, the curated image model registry, or an image provider adapter
  - changing image generation records, their links to Messages, image cards, or provider keys in Settings
  - changing avatar generation or its provider credential
  - adding a record kind that Messages link to rather than embed
status: accepted
---

# ADR 0047: Agents Generate Images Through Haus

## Context

Only some harnesses can make images natively, and none exposes a model, an exact size, or a cost.
Agent work needs a real model id, an exact size, a file on disk, and a cost on every image. Work
that outlives its first message also needs to show up in more than one conversation without
being re-posted or duplicated.

## Decision

- **`haus image` is the Agent surface.** `haus image models`, `generate`, and `wait` work on every
  harness, because the CLI is the Agent's only output channel
  ([ADR 0014](0014-cli-is-the-agents-only-output-channel.md)).
- **The Server owns a curated registry and the providers.** One model per job per provider, OpenAI
  and Gemini adapters, no superseded models. Adding a model is a Server change.
- **Linked records, not embedded ones.** Each generation is one image and one `ImageGeneration`
  record that belongs to no Message or chat. Messages link it with `image-generation://<id>`, and
  the Server projects linked records onto the Message read. Every link renders the same live card.
  The Server records links at send time. Anyone who can read a linking Message can see the record,
  a lifecycle change reaches every chat that links it, and an author may link only what they can
  already see. A link grants no action.
- **Generation is detached.** `haus image generate` never posts. It prints a link as soon as the
  record exists and returns. `haus image wait` writes the file into the workspace when needed.
  Success never wakes the Agent; a failure on a linked generation sends one inbox notice.
- **The Server Owner supplies provider keys** in an Owner-only Settings section. They are stored
  per Server and per provider, and no API returns them. Haus ships no image keys. A model without a
  key is listed as unavailable.
- **Avatar generation is its own Server-owned service,** shared by the Agent CLI and the App. It
  takes one short concept, uses the release-owned pixel-art prompt, and returns one normalized
  image without changing any identity. One in-flight call per actor and a two-call Server-wide
  limit bound parallel requests. Its provider credential never leaves the Server.
- **Runtime-native image tools stay allowed.** `haus image` is the standard path for images people
  will see or that need a specific model.

## Consequences

- Cost shows on every card, the CLI result, and the Activity step.
- Image generation spends the Owner's provider account with no cap.
- Haus persists avatar bytes only in an applied avatar. There is no draft store.
