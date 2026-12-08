---
summary: Waiting means unread, cleared by viewing in focus or Mark read. A human is addressed by @mention, inline reply, a Task started from their message, or their DM, and one shared rule in @haus/api decides who a message notifies on every client. There is no inferred attention tier; Decisions are explicit (ADR 0066).
read_when:
  - changing what counts as unread, Mark read, or the unread badge
  - changing who a new message notifies on iPhone, desktop, or web, or the APNs badge
  - changing `message.created`'s notification facts or `messageNotificationReason`
  - considering an attention tier, a Done marker, or "unanswered" logic above unread
status: accepted
---

# ADR 0038: Waiting Is Unread, Not Attention

## Context

An earlier Inbox had a "Needs you" tier above unread: addressing the viewer had not answered or
marked Done. In practice it counted every Agent DM message, reading did not clear it, and Done
became a chore. Two meanings of "waiting" had to be explained in every client. Raft has no
attention tier: its inbox is unread conversations, cleared by viewing or mark-read.

## Decision

- **A human is addressed** by an @mention, an inline reply to their message, a Task started from
  their message, or any message in their DM. Humans are never addressed by inferred intent.
- **Waiting is unread.** A chat is unread when it holds messages from others above the viewer's
  read marker. There is no attention tier, Done marker, or "unanswered" logic. An Agent that needs
  a person's call writes an explicit Decision ([ADR 0066](0066-decisions-are-what-needs-you.md)).
- **Clearing is reading.** Viewing a chat marks it read only while the window is visible and
  focused. Mark read calls `chat.markRead`. There is no parallel endpoint.
- **One notification rule.** `messageNotificationReason` in
  `packages/haus-api/src/message-notification.ts` decides who a message notifies: every DM
  message, and in channels and Tasks a mention, a reply to the person's message, or a message in a
  Task started from their message. A Captain chat's subscribed members hear every message there.
  `message.created` carries every fact the rule reads. iPhone push on the Server and desktop and
  web notifications in the App both call it, so they cannot drift.
- **The badge counts unread chats.** The App badge and the APNs badge share the Server's unread
  count predicate, so they agree with the chat list.

## Consequences

- A DM notifies every time. Opening it clears the unread without muting the next message.
- A mention the viewer read but did not answer does not stay pinned. The notification and the
  mention chip are its whole presentation.
- An iPhone push waits a short grace period and is skipped when the read marker already covers the
  message, so a message read in a focused window does not also buzz the phone. This is built on
  read state, with no presence tracking.
- The App suppresses its own notifications when the window is focused, when disabled in Settings,
  for messages from before load or a reconnect's catch-up, and for messages already read.
