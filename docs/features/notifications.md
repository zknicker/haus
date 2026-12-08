---
summary: Who a new message notifies and how. The one notification rule, desktop and web notifications, macOS background behavior, and iPhone pushes, badges, and Focus.
read_when:
  - changing who a new message notifies on desktop, web, or iPhone
  - changing notification text, grouping, permission, or the Test notification row
  - changing the iPhone push, its badge, or its Focus behavior
---

# Notifications

One rule decides who a new message notifies, separate from unread state
([ADR 0038](../adr/0038-inbox-is-unread-not-attention.md)). A person is notified about a message
they did not write when it is in a DM they belong to, or, in a Channel or Task, when it
@mentions them, inline-replies to their message, or sits in a Task that started from their
message. `messageNotificationReason` in `packages/haus-api/src/message-notification.ts` is that
rule, and the Server and the App both call it. Reading a Chat never stops the next notification;
only a message already read is skipped.

## Desktop and web

- The App notifies while its window is hidden or unfocused. The title is the author, plus
  `in <place>` outside a DM; a Captain chat is named by its Captain. The body is the message on
  one line. Clicking opens the conversation. A newer notification in the same Chat replaces the
  older one.
- Only live messages notify. Messages that arrived while the App slept or was offline show as
  unread instead.
- With several tabs open on one Server, one tab notifies, so each message notifies once per
  browser. The desktop App and a browser each notify on their own.
- Permission is asked only from the toggle in Settings → Notifications, never on page load. Its
  **Test notification** row shows one on demand.
- On macOS, closing the last window hides it and Cmd+Q quits, so notifications keep arriving with
  no window open.
- A closed browser tab gets nothing. Browser Web Push waits on a VAPID key pair and a service
  worker.

## iPhone

- Every message the rule names sends an APNs push to each of the person's devices, even while
  Haus is closed, if they can still see the Chat. The push waits a few seconds and is skipped if
  they read the message anywhere first.
- The title is the author, plus `in #channel` outside a DM, and the body is a short plain-text
  preview. Pushes group by conversation, and a tap opens it.
- The badge counts the person's unread Chats and followed Tasks across every Server
  (`chat.unreadChatCount`), and the app sets its icon from the same count.
- An Issue someone else assigned to the person pushes, and so does a comment on an Issue they
  subscribe to. The iPhone app does not open Issue pushes yet.
- **Focus.** A DM breaks through Focus when its sender is an allowed person. In a Channel or Task
  only a mention or a reply to the person's message does. Haus never marks pushes Time Sensitive.
- The Server sends pushes only when an APNs key is configured ([iPhone Push](../operations/ios-push.md)).
