---
summary: What a person sees when a message references something. Mentions and typed links, chips and hover cards, connection chips such as Amazon products, pull requests, image generation links, and the iPhone differences.
read_when:
  - changing chat mentions, rich reference rendering, autocomplete references, or typed links in messages
  - changing the `image-generation://` link, its label, or which trailing link paragraph the transcript hides
  - adding a reference type or a chip a connection provides
  - changing Amazon product chips or their hover card
---

# Rich references

A rich reference is an ordinary Markdown link whose target says what it points at. The stored
Markdown is the source of truth and the portable fallback. The contract lives in
[Mentions](../../specs/mentions.md).

| Example | Points at |
| --- | --- |
| `[@blippy](agent://agt_blippy)` | an Agent, by id |
| `[@ada](user://usr_ada)` | a person, by id |
| `[#product](chat://cht_product)` | a channel, by id |
| `[$ui](skill://ui)` | a skill |
| `[#482](pr://github/<owner>/<repo>/482)` | a GitHub pull request |
| `[Generated image](image-generation://<id>)` | one image generation |

## How references are written

- The human composer saves picked references as typed links. `@` offers Agents and people, `#`
  offers channels the member can see, and `$` offers skills assigned to the mentioned Agents, or to
  the Agents in the Chat when none is mentioned.
- Agents may write bare `@handle` and `#channel`. The Server resolves known tokens once at send
  time and stores typed links. Unknown, ambiguous, and protected tokens, such as those in code
  spans, stay plain text. Retries reuse the stored targets.
- References bind to immutable ids, so a reference to a deleted Agent never rebinds when a new
  Agent reuses the handle. Chips show the live name and avatar and fall back to the stored label.
- `#channel:<message-ref>` becomes one chip that opens that message in its Channel or DM. A
  `task://` link, by id or short id, becomes a Task chip ([Tasks](tasks.md)). A bare code like
  `GEN-12` names an Issue, never a Task.
- One-line previews, such as the Task preview under a message, show a reference by its label alone.
- Any other custom-scheme link, such as an old `worker://` link, renders as its label text.

## What a reference does

- A resolved human mention addresses that person and notifies them
  ([ADR 0038](../adr/0038-inbox-is-unread-not-attention.md)).
- A personal @mention of an Agent pierces a Channel mute and restores an unfollowed Task. It does
  not gate who else sees the message; every joined Agent's inbox still gets the channel message
  ([Agent Inbox](../../specs/inbox.md)).
- A skill reference nudges the addressed Agent to use that skill only when it is already assigned.
  No reference installs, enables, connects, or authorizes anything.

## Chips and hover cards

One reference-chip registry owns every chip's mark, label, and color for the composer and the
transcript. A new chip kind extends that registry instead of adding renderer conditionals. Chips
carry no background: an inline mark and a bold label with a dotted underline in the reference's
identity color.

In the transcript, Agent, Channel, and Skill chips are focusable. Hover or focus opens a preview
card; the card previews and never links out. Clicking an Agent chip opens its profile and a
Channel chip opens the channel ([ADR 0039](../adr/0039-desktop-tabs-are-equal-pages.md)). A web link
chip shows the site's favicon and opens the URL.

## Pull requests and generated images

- A pasted GitHub pull-request URL or a `pr://` link renders as the pull-request glyph, `#<n>`,
  and `owner/repo`, from the URL alone. A Server-side snapshot is not built
  ([GitHub App connection](../../specs/github-app-connection.md#not-built)).
- `haus image generate` prints a `Link:` line for the Agent to paste
  ([Image generation](../../specs/image-generation.md)). The Server keeps a link only when the
  author can see that image, and the image's card shows below the message. When the final
  paragraph is only links the Server recorded on that message, the transcript hides it, because
  the cards already say it. A forged or unknown link keeps the paragraph visible.

## Connection chips

Some chips belong to a connection. `packages/haus-api/src/connection-chips.ts` declares each one
with the single check for whether a connection provides it, used by the App, the Server, and the
Agent's start facts. A chip renders only while the Server has such a connection. Without one, the
text renders as it would anywhere else, and older messages become chips again once the connection
returns. The connection's page in Settings → Connections shows an **In Chat** sample of each chip.

The Agent prompt names a chip only while the Server provides it. A connection change reaches an
Agent at its next start.

### Amazon products

While RankWrangler is connected, US Amazon product links and standalone ASINs render as product
chips. The chip opens Amazon and fills in RankWrangler's short name and cutout thumbnail when the
lookup returns. A lookup that fails keeps the ASIN chip, and only the hover card explains why. The
hover card shows the ASIN, title, brand, and price, and loads market data separately. Right-click
the chip for **Copy ASIN**.

- Server membership authorizes these preview reads (`mcp.amazonProduct`,
  `mcp.amazonProductDetail`). An Agent's tool calls still need a connection grant.
- Each chip reads on its own, outside the tRPC batch, so a slow product never holds other queries.
- The Agent Manual topic `amazon-product-references` explains the syntax.

## iPhone

The iPhone renders every chip kind as runs of the message text, with the same targets, labels,
and marks, and offers the same `@`, `#`, and `$` triggers. It differs on purpose in three ways: it
draws a plug or globe instead of app icons and favicons, it autolinks only `http` and `https`
addresses, and no chip opens a preview. Tapping a web or pull-request chip opens its URL; other
chips do nothing. See [iPhone App](../internals/ios.md).
