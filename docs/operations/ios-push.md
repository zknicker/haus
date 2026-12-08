---
summary: iPhone push (APNs) for message and Issue notifications. Who gets a push, how the Server sends it, and the one-time Apple and 1Password setup and rotation.
read_when:
  - enabling, rotating, or debugging iPhone push notifications
  - changing `push.registerDevice`, `push.unregisterDevice`, or the push payload
  - changing how pushes behave under iPhone Focus
  - changing the App ID capabilities, entitlements, or provisioning profiles of the Haus iPhone app and its Notification Service extension
---

# iPhone push

The Haus Server pushes an iPhone alert for every message that notifies a person under the shared
message notification rule ([Notifications](../features/notifications.md)): every message from
someone else in their DMs, and in a Channel or Task one that @mentions them or replies inline to
their message. It also pushes Issue assignments and comments on subscribed Issues. The Server owns
device registrations and the APNs connection; the iPhone only registers.

## Contract

`packages/haus-api/src/push.ts` owns the procedures and payload schemas, and `push-payload.test.ts`
keeps the worst-case payload under the 4 KB APNs limit. The rules no schema shows:

- A push waits a short grace period and is skipped when the person already read that message
  anywhere. A Task message checks the Task's own read marker, not its Channel's.
- The author, and anyone without live membership, a device, or access to the Chat, is never
  pushed.
- Pushes carry the sender and conversation for Communication Notifications, so banners show the
  sender's avatar. The extension donates the notify reason, so Focus lets mentions and replies
  through. Pushes are never Time Sensitive.
- The badge counts unread Chats plus followed unread Tasks across every Server, the same count the
  app reads from `chat.unreadChatCount`.
- Each push is sent once and never retried. A `410` or `400 BadDeviceToken` deletes the device;
  any other refusal is logged and kept in `push_devices.last_error`.
- Sends run off the message send path and never fail it. The queue is in memory, so a restart
  drops pending pushes.
- `InvalidProviderToken` means the key or team id is wrong: push stays off until restart.

Development builds register with `environment: 'sandbox'`; TestFlight and App Store builds use
`production`.

## One-time setup

1. Enable **Push Notifications** and **Communication Notifications** on the App ID
   `chat.haus.ios` ([iOS TestFlight](ios-testflight.md) covers the extension IDs and profiles).
2. Create an APNs authentication key (Keys → **Apple Push Notifications service**). One key serves
   sandbox and production. Download the `.p8` once.
3. Store it in 1Password as `Apple Push - Haus` in both `Development` and `Production`, with
   `key_id` (the 10-character key id) and `private_key` (the full `.p8` PEM, newlines kept).
4. Regenerate **Haus CI App Store** after the capability change so it carries the push and
   communication entitlements.
5. Redeploy the Server. Startup logs `iPhone push enabled: APNs key <id>`, or
   `iPhone push disabled: APNs key not configured` without the item.

To rotate, create a new key, update both items, redeploy, then revoke the old key in Apple.
