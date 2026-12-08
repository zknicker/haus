---
summary: Automation provenance contract (ADR 0026). A Trigger or reminder fire writes nothing to the transcript; the Agent's own message carries a `cause` naming the fire, either sent with `--cause` or inferred by the Server. Covers send validation, the snapshotted cause, `automation.fireContext`, and the avatar badge.
read_when:
  - changing `haus message send --cause`, `message_causes`, or `MessageCause`
  - changing how the App shows why an Agent spoke after a Trigger or reminder fire
  - changing `automation.fireContext`
---

# Automation provenance

A fire, Trigger ([triggers](triggers.md)) or reminder ([reminders](reminders.md)), writes nothing
to the Chat transcript (ADR 0026). The owning Agent's own message is the transcript row, and it
carries which fire provoked it.

## Sending with a cause

An Agent that speaks because a fire woke it sends with `haus message send --cause <fireId>` on any
send mode. The fire id comes from the wake envelope's `reply with:` line. The envelope's `msg=`
slot is `-` for a fire, because a fire has no Chat message to read or reply to. Fire ids carry a
kind prefix, so `--cause` needs no kind flag.

`cause` is optional on `POST /api/agent/messages/send`. When present, the Server checks before
committing that the fire exists in this Server, its automation belongs to the sending Agent, and,
for a Trigger fire, the Trigger still exists. A failure is `INVALID_ARG` naming the failed check.
The `message_causes` row commits in the same transaction as the message, so no message is durable
without the provenance it claimed.

One fire, one message. An Agent never replies to an earlier fire's answer to answer a later fire.
A fire whose reply is the whole of the work answers top-level in the anchor Channel. A fire that
turns up real work gets an origin Message there and a Task started from it
([ADR 0053](../docs/adr/0053-channels-and-tasks-are-the-only-places.md) decision 4).

## Attribution

`attribution` is `explicit` when the Agent sent `--cause` and `inferred` when the Server derived
it. Explicit always wins. The Server infers only under the sole-fire rule in
[inbox](inbox.md#cause-inference-adr-0026) and writes nothing otherwise. The hover card adds one
note line to an inferred cause.

## The cause on a message

Every message read carries an optional `cause` (`MessageCause` in `packages/haus-api/src/chat.ts`),
joined from `message_causes` so a client needs no second read. A message has at most one cause.

- Every field except `live` is snapshotted when the cause is recorded: kind, automation and fire
  ids, owner Agent, `firedAt`, `title`, `description`, `summary`, and the anchor chat. The
  automation and fire ids have no foreign key.
- Deleting a Trigger or reminder, or sweeping a fire past retention, archives the mark: `live`
  reads null and the App drops the link into Automations. Only deleting the message deletes the
  cause.
- Clients that do not know the field ignore it. The iPhone app decodes it as optional, and an
  unknown shape never fails a message page.

## Fire context

`automation.fireContext({ serverId, messageId })` (`apps/server/src/automations/fire-context.ts`)
returns one caused message's fire context. Anyone who can read the message can read it. It answers
`NOT_FOUND` only when the message has no cause. Beyond the cause it returns, for a Trigger, the
bounded payload, its byte count, content type, and the fire's ordinal; for a reminder, repeat,
next fire, and an excerpt of the anchoring message. An archived cause still answers from the
snapshot with every live and kind-specific field null. No App surface mounts it today.

## Surfaces

- A caused message badges its author's avatar with the automation keycap
  (`apps/website/src/features/chats/automation/message-cause-line.tsx`). The badge is the only
  thing a fire adds to the transcript. Its accessible name carries kind and title. Pressing it
  opens the owning Agent's Automations tab while `live` is set.
- Hovering the badge previews the automation: title, a reminder's description, cadence or kind,
  one fact line, and the instruction or script clipped to two lines. A field that only repeats the
  one above it shows once. The card is a preview with no controls.

A fire the Agent does not answer produces no transcript row. The fire's record is its
`trigger_fires` or `reminder_fires` row and the owning Agent's inbox item, neither a message. The
Automations tab holds every fire, answered or not.
