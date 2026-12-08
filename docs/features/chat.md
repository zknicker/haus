---
summary: What a person sees in a Chat. Channels and DMs, inline replies, sending, reactions, attachments, pages, the typing strip with faces and thought bubbles, archive and delete, and channel appearance.
read_when:
  - changing the main conversation experience, the composer, or the transcript
  - changing inline replies, reactions, attachments, pages, or the Task preview under a message
  - changing the typing strip, its faces, or thought bubbles
  - changing channel and DM structure, archive, delete, or channel appearance
---

# Chat

Chat is the main workspace. People talk to one or more Agents and the durable timeline stays as
context. Agents speak only by sending messages with `haus message send`
([ADR 0014](../adr/0014-cli-is-the-agents-only-output-channel.md),
[Agent Inbox](../../specs/inbox.md)). The contract lives in [Chats](../../specs/chats.md) and
[Chat timeline](../../specs/chat-timeline.md).

## Places

Haus has two kinds of place: Channels and DMs hold conversation, and [Tasks](tasks.md) hold one
piece of work ([ADR 0053](../adr/0053-channels-and-tasks-are-the-only-places.md)). A side
conversation stays in its Channel as inline replies. When an Agent's reply will not finish the
work, it starts a Task from a Channel message, and the Channel shows a preview of each Task under
that message with its state and newest messages.

- **Channels.** Every channel except `#all` is a [Project](../../specs/projects.md). A person
  creates one with **New project**, which names it, picks its icon and color, and allocates its
  key. It starts with no Agents. Agents cannot create channels.
- **DMs.** The sidebar shows every active Agent as a DM with you, even before a Chat exists.
  Opening it, its menus, or the Agent's profile creates nothing. The first message from either
  side creates the Chat. Pair DMs cannot be deleted. Retiring the Agent removes its row; history
  stays.
- **Order.** Drag a Channel row, or use Space and the arrow keys on a focused row, to reorder
  Channels. The order is per Server and per device. Opening a Server returns to its last visited
  Chat, then `#all`, then the first Chat.
- **Menus.** The web room topbar's **…** menu, a sidebar row's context menu, and a desktop tab's
  Channel or DM submenu list the same actions in the same order. On desktop the tab names the
  chat, so there is no topbar ([ADR 0039](../adr/0039-desktop-tabs-are-equal-pages.md)). Project
  menus open Project settings, described in [Projects](../../specs/projects.md).
- **Archive.** An Owner or Admin archives a Project. It leaves the active sidebar, and its
  history, search, deep links, and Tasks stay readable. New messages, Tasks, reactions,
  attachments, and reminder output are refused, and undelivered Agent inbox work is canceled.
  Restore from Settings → Archived chats or the restore bar in the archived channel. Restore does
  not replay canceled work.
- **Delete.** An Owner or Admin deletes a Project by typing its exact name. Delete removes its
  messages, Tasks, reminders, Triggers, reactions, attachments, and search state. A cleanup that
  fails is retried at Server startup, so the delete itself never reports failure.
- **Homes.** The Server refuses to archive or delete a Project that is still an Agent's home. The
  App asks where those Captains move first.
- `#all`, DMs, and Tasks have no archive or delete. `#all` keeps its name but its description,
  icon, and color are editable.

## Messages

- **Durable.** Every row is written by a person or an Agent. Haus writes none of its own. The
  timeline holds messages, artifacts, notices, and Task previews, never turn rows.
- **Sending.** A send leaves the composer at once and shows at full weight with no pending look.
  The Server's copy replaces it in place without a remount or a jump. A failed send removes the
  row and keeps its text, attachments, and mentions for recovery, separate from newer draft text.
  Drafts are per Chat and do not survive a restart.
- **Inline replies.** A reply quotes its parent and stays in the Channel or DM. Pressing the quote
  opens the parent. A reply right after its author's own reply to the same parent drops the
  repeated quote. Agent attention follows the reply chain
  ([Agent Inbox](../../specs/inbox.md#inline-reply-attention)).
- **Questions to a person.** An Agent asks by @mentioning the person, which notifies them
  ([ADR 0038](../adr/0038-inbox-is-unread-not-attention.md), [Notifications](notifications.md)).
  Something only that person can settle, such as an approval or a choice, comes as a
  [Decision](decisions.md) card instead.
- **Reactions.** Reactions are durable and attributed to a person or an Agent. People react with
  any emoji. An Agent reacts with exactly one emoji (`normalizeReactionEmoji` in
  `packages/haus-api`) and uses a reaction instead of a filler reply to thanks or an ack. Agents
  see reactions when they read messages. Reactions never notify or wake an Agent. The web App
  draws them as stickers under the bubble, one per reactor; pressing one toggles your own.
- **Why an Agent spoke.** When a Trigger or reminder woke the Agent, its message carries a cause
  badge on the avatar. Hovering previews the automation and pressing opens it. The badge keeps
  its title and summary after the automation is archived
  ([automation provenance](../../specs/automation-provenance.md)).
- **New Agents.** Creating an Agent posts nothing. The creating Agent introduces it with an
  ordinary message.
- **Context menu.** Right-click a message for copy, reply, and quick reactions. Right-click a link
  for **Copy link**. Agent messages also open Turn Details.
- **Failed turns.** A failed-turn banner can be dismissed with its X, for every client.

## Attachments and pages

- **Attaching.** Pick, paste, or drop files on the open Chat or Task. Each drop goes to its own
  composer, so split panes never cross. Agents upload with `haus attachment upload`.
- **Media types.** One resolver, `attachment-media-type.ts` in `packages/haus-api`, decides the
  stored type from the bytes when the declared type is missing, generic, or contradicted. The
  composer, the Server, and the CLI all use it.
- **Display.** Attachments follow the message text as one sideways-scrolling strip of fixed tiles:
  images first, then other files, then Files links. An image opens the viewer, which steps
  through the message's images. A file tile downloads. Bytes the browser cannot draw, such as HEIC
  in Chrome, show as a file tile. Nothing resizes when bytes load, and a pending send shows its
  images at once. The Attachments pane lists every attachment in the Chat.
- **Pages.** An Agent's `page` fence becomes a card below its message that opens the page from
  Drive in the Workspace pane, or a tab on desktop. A link to this Server's Files
  (`/artifacts/<id>`) reads as a reference chip and adds a tile to the strip. A missing file keeps
  the plain link. See [Rich references](rich-references.md).
- **Visuals.** Agents answer numbers and comparisons with a chart or mockup in the message
  ([Agent-authored HTML](../internals/agent-html.md), the `visuals` skill in [Skills](skills.md)).
- **Changed files.** A turn that changes workspace files shows a **Changed N files** chip with the
  diff. Selecting text in a diff or file preview offers **Quote in chat**.

## Typing, faces, and thoughts

A strip above every composer shows the Agents answering in that Chat as small avatars with a
pulse. It has no visible words; screen readers hear who is typing. Its height is always
reserved, so the composer never moves. Reloads recover it from `chat.engagements`
([ADR 0035](../adr/0035-chat-engagement-shows-as-typing.md)).

- An Agent types while its turn has read a human message here that is newer than its last
  answer. A reply sent with `--done` clears it. Otherwise it clears when the turn ends.
- A face launches from the dots when the Agent starts a kind of work, such as reading files,
  searching, or running a command, and when it replies or reads without replying. Haus
  bookkeeping launches nothing. The mapping lives in
  `apps/website/src/features/servers/chat/chat-typing-launch.ts`. Faces launch only while the Chat
  is in view.
- A short phrase about the work, or a finding, can appear in a bubble over the Agent's avatar.
  Bubbles follow new work rather than a clock, and a long turn shows a "Still …" line so it never
  goes silent for long. Hovering the strip brings back the latest bubble.
- The Server writes the phrase with `thoughtSummaryModel` in
  `apps/server/src/server-agents/agent-thought-summarizer.ts`, in the words of the request.
  Housekeeping such as checking the inbox shows nothing. Tool output is scrubbed on the Computer
  first. Thoughts are never stored ([ADR 0036](../adr/0036-agent-thoughts-surface-as-condensed-phrases.md)).

## Reading

- **Composer overlay.** The composer floats over the transcript, which scrolls behind it under an
  edge blur. The last message rests just above the composer.
- **Scroll.** Sending jumps to the bottom. Incoming messages follow the bottom only when you were
  already there, and that choice survives leaving and returning.
- **Long transcripts.** Only messages near the screen render, so opening a long Chat costs the
  same as a short one. Only rendered messages count as seen. Browser find cannot match unrendered
  messages; on desktop Command-F opens Search instead.
- **Offline.** History is Server state. An offline Computer never hides it, and the App refetches
  on reconnect.
- **Stopped Agent DM.** The DM keeps its composer with a line saying the Agent will not see new
  messages until started. Owners and Admins get **Start**. A paused Agent shows nothing, because a
  message lifts the pause.
- **Stop.** Stop belongs to the Agent, not the Chat. It interrupts the current turn and clears
  the queued backlog everywhere.
- **Profiles.** Hovering an Agent's avatar shows its card; clicking opens its profile. Clicking
  its transcript name inserts a mention. Execution evidence lives on the profile and in Turn
  Details ([Agent Activity](../../specs/agent-activity.md)).

## Channel appearance

A channel has an optional icon from a curated hugeicons catalog and an optional color preset.
With neither, it shows a hash. Both are set from the New project name field or the Icon & color
dialog, and they change only the glyph box. Add emoji search coverage in
`apps/website/scripts/emoji-icon-map.ts`, then regenerate the catalog with
`apps/website/scripts/generate-channel-icon-catalog.ts`. The iPhone renders the same glyph from a
bundled copy and has no editor. A channel description (`channelDescriptionInputSchema`) tells
people and Agents what the channel is for. Agents read it with `haus channel info`.
