---
summary: Image generation contract (ADR 0047). A Server-owned, curated multi-provider capability Agents reach through `haus image`; each generation is one image and one standalone record that Messages link to and render as a card. Covers keys, sizes, the CLI verbs, the failure notice, records and links, cards, realtime, and native runtime images.
read_when:
  - adding or changing `haus image`, the curated image model registry, or an image provider adapter
  - changing image generation records, their links to Messages, image cards, cost, or `imageGeneration.onUpdated`
  - changing how generated images reach attachments or an Agent's workspace
  - deciding between Haus image generation, avatar generation, and runtime-native image tools
---

# Image generation

Every Agent, on every runtime, renders images through `haus image`
([ADR 0047](../docs/adr/0047-agents-generate-images-through-haus.md)). The Server owns the
providers, the keys, and a short curated model list. One generation is one image and one durable
record, addressable as `image-generation://<id>` and linked from Messages, not embedded
([ADR 0044](../docs/adr/0044-cloud-agent-work-is-referenced-not-embedded.md)). Every finished image
is an ordinary attachment.

## Rules

- `haus image models`, `generate`, and `wait` are the Agent surface, because the CLI is an Agent's
  only output channel ([ADR 0014](../docs/adr/0014-cli-is-the-agents-only-output-channel.md)).
- Provider adapters run on the Server with the Server Owner's own keys. Keys never reach the App, a
  Computer, or a workspace.
- The registry (`apps/server/src/image-generation/image-generation-registry.ts`,
  `packages/haus-api/src/image-generation-models.ts`) holds one model per job per provider and no
  superseded models. Changing it is a Server change only.
- One generation, one image. No count, batch, or retry; another model is another generation.
- No silent coercion. A request the model cannot render exactly fails before any provider call,
  naming the nearest supported option.
- No draft-then-finalize and no upscale. Resolution and quality are plain options.
- Every image shows its model and cost on the card, the lightbox, the CLI result, and Activity.
- No spend cap, no batch APIs, no provider aliases (`--model` is required), no masks or
  inpainting, no concurrency limit (provider rate limits fail the generation).

## Provider keys

Haus ships no image keys and never reads Server environment for them. The Owner adds one key per
provider in Settings → Image generation (`image_generation_keys`, a Server-only secret row like
`mcp_secrets`).

- No API returns a key. Reads return `{ provider, connected, updatedAt, models }`, with no last-4
  hint.
- Only the Server Owner may set or remove keys
  (`packages/haus-api/src/image-generation-settings.ts`).
- A provider with no key lists its models unavailable with reason `no-key`, and `generate` against
  one fails before any record is created.
- A rejected key fails with the fixed auth reason, never provider text.

## Sizes

- OpenAI takes exact pixels within the provider's bounds (multiples of 16, ratio 1:3 to 3:1).
- Gemini takes an aspect plus a resolution (`1K`, `2K`, `4K`). `--size WxH` on a Gemini model is
  always rejected (`IMAGE_GENERATION_INVALID`) naming the nearest aspect and resolution; Gemini
  sizes are never derived from pixels. An unsupported aspect names the two nearest.
- `--aspect` and `--resolution` on an OpenAI model map only when exact.
- The result reports the actual rendered pixel size read from the returned bytes.

## `haus image generate`

- Creates the record and returns at once. It takes no target and never posts; a generation belongs
  to no Chat or Message.
- It prints the generation id and a `Link:` line, and tells the Agent to include that link in a
  `haus message send` now. The card renders at the link and updates live. Several links in one
  message render side by side.
- `--reference` makes an edit or style match, up to the model's reference limit. A workspace path
  is uploaded as an attachment first, so the record only names attachment ids.
- It writes no file.

## `haus image wait`

- Polls until `ready` or `failed` (default timeout 5 minutes), downloads the image into the
  workspace (`generated-images/` by default), and prints its details. The receipt tells the Agent
  the card already shows the image, so it does not post it again.
- Re-runnable, so a dropped CLI never strands a paid image. Timeout exits non-zero and the
  generation keeps running.

## Failure notice

An Agent posts the link and moves on; `wait` is only for a next step that needs the file. So a
generation that reaches `failed` sends its requesting Agent exactly one inbox notice:

- Source `image_generation_failed`, concrete and bodiless, automation-authored for the chain
  budget, deduped on `image-generation-failed:<generation id>`.
- It lands in the Chat of the earliest live Message that links the generation.
- An unlinked failure sends nothing. Every inbox lane assumes a Chat except the dedicated chatless
  ones.
- A success never enqueues anything.
- A fast failure can beat the link, so the `haus message send` receipt carries
  `failedImageGenerations` for every linked generation already failed, and the CLI prints one line
  each.

## Records and links

The record shape is in `packages/haus-api/src/image-generation*.ts`. Rules:

- States are `pending → generating → ready | failed`.
- Cost comes from provider-reported usage and the registry price table (`basis: 'usage'`), else
  the registry estimate (`basis: 'estimate'`). Surfaces label estimates. A billed failure keeps its
  cost.
- A ready image is an attachment owned by the requesting Agent. Messages stay append-only, so it is
  never added to an existing Message's attachments; the linking Message shows it by projection.
- Links follow ADR 0044: an `image_generation_links` row per `(Message, generation)` written in the
  Message's insert transaction; a link survives only when the author can already see the
  generation; anyone who can read a linking Message can see the generation; the requesting Agent
  always sees its own.
- The prompt is stored. Provider responses beyond the image bytes, usage, and an error summary are
  not.
- Failed generations are kept like ready ones.

## Cards

Each linked generation renders as one card at its link, with the model, resolution, and cost in
the footer (`~` marks an estimate). The card is the chat media tile in every state, so it never
reflows. A line made only of generation links becomes a strip of cards; consecutive strips merge.
A recorded generation whose link the text lacks follows the last segment. There is no aggregate
total. An older client renders the Message text, links included.

## Realtime

`imageGeneration.onUpdated` (`imageGenerationUpdatedEventSchema`) fires once per linking Message on
every state change and new link. The App invalidates that Message's `chat.message` entry.

## Runtime-native images

Codex's built-in image tool stays allowed; it bills the operator's ChatGPT plan. Its outputs carry
no Haus model or cost. The `images` Manual topic teaches `haus image` first: use it for any image
people will see or that needs a specific model.

## Follow-ups

- iOS renders the generation link as text.
- Activity derives image steps by parsing CLI output; a typed generation reference would replace it.
