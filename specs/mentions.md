---
summary: Rich references contract. Typed Markdown links in message text are the durable source of truth; how the composer serializes them, how Agent sends canonicalize bare `@handle` and `#channel` tokens, what each kind does for addressing and notification, and how chips render.
read_when:
  - changing composer @ or $ autocomplete, rich reference rendering, or transcript mention rendering
  - changing how an @mention addresses an Agent or notifies a human
  - adding a rich reference kind
---

# Rich references

Rich references are typed links in message text. The visible Markdown is the durable source of
truth; saved messages render and route from content alone, never from a parallel mentions
metadata index. Kinds and parsing are `packages/haus-api/src/rich-references.ts`.

```md
[@Haus](agent://agt_primary)
[@Ada Lovelace](user://usr_ada)
[$ui](skill://ui)
[#product](chat://cht_product)
[#product message](chat://cht_product?thread=msg_12345678aaaaaaaaaaaaaaaaaaaaaaaa)
[Fix login](task://tsk_0123456789abcdef)
```

## Canonicalizing Agent sends

Human composer selections are serialized as explicit typed links. Human-typed bare `@name` text
stays plain text. Agent output may use bare `@handle` and `#channel` tokens; the Server
canonicalizes each known token once at send time:

- A token becomes an immutable typed link only when it resolves to one known Agent, active human
  member with a handle, or channel. Ambiguous handles, including an Agent and a human sharing one,
  stay plain text.
- `#channel:<message-ref>` resolves to that message as `chat://<chat-id>?thread=<message-id>`.
  The `?thread=` key is the stored wire form; since
  [ADR 0053](../docs/adr/0053-channels-and-tasks-are-the-only-places.md) it names one message.
  Message refs accept the CLI short id.
- Unknown tokens and protected text (code spans, Markdown constructs) are never rewritten.
- Retries resolve against the stored targets, so a rename cannot rebind an earlier send.

Agents may save `user://` and `agent://` links (from `haus server info --humans`/`--agents`) in
notes and reuse them; the id stays the identity if the handle changes.

## Kinds

| Kind | Target | Behavior |
| --- | --- | --- |
| `agent` | `agent://<id>` | Addresses the Agent ([inbox](inbox.md#hearing)). A top-level human Channel message that mentions Agents goes to them alone when Jev judges so at `routingThreshold` (0.8) confidence (ADR 0030). |
| `user` | `user://<id>` | Addresses that human ([ADR 0037](../docs/adr/0037-humans-are-addressed-by-mention.md)). The Server records `chat_messages.mentioned_user_ids`, and a Channel or Task mention notifies them. Wakes no Agent. |
| `chat` | `chat://<id>` | Opens the channel by immutable id. |
| `task` | `task://<id>` | Opens the Task. Bare Issue codes are [Issue references](issues.md#references). |
| `image-generation` | `image-generation://<id>` | Renders the generation card ([image generation](image-generation.md#cards)). |
| `skill` | `skill://<id>` | Visual. Grants nothing and changes no enabled skills. |
| `plugin`, `app` | `plugin://…`, `app://…` | Preserved. Never installs, connects, or authorizes anything. |
| `file`, `directory` | absolute path | Preserved. Never attaches contents. |

Unknown Markdown links render as ordinary links.

## Composer triggers

- `@` after start or whitespace offers Agents in the chat and active human members.
- `$` offers skills, scoped to the Agents the draft links, else the chat's Agents. The scoping is
  advisory.
- `#` offers channels the member can see.
- `/` at the very start opens commands, which are not references.

## Rendering

Rendering is presentation only; the Markdown stays readable without Haus. Chips are rebuilt by
parsing content.

- One shared reference chip component serves every surface. A kind registry owns icons, labels,
  colors, and fallbacks, so a new kind adds no conditionals to renderers.
- The chip has no background: an identity mark plus a dotted-underline label in the kind's color.
- Agent chips resolve the live avatar and name from the Agent record, with the stored label as
  fallback. Unknown or departed humans keep the stored label.
- Transcript Agent, Chat, and Skill chips are focusable previews; composer chips are inert.
- Bare ASINs and US Amazon product URLs render as product references without rewriting stored
  Markdown ([rich references](../docs/features/rich-references.md#amazon-prototype)).

## New kinds

- Require typed syntax at the durable boundary. An Agent send path may accept bare tokens only if
  it canonicalizes them before persistence.
- Use a durable, typed target, keep the message readable without Haus, and never rely on persisted
  metadata for identity.
