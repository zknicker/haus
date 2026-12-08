---
summary: The one identity mark for Agents and people. An uploaded square image or initials, its storage and URL contract, Server-side generation, and the one React component that draws it.
read_when:
  - rendering an identity mark for an Agent or a person anywhere in the App
  - changing avatar upload rules, storage, generation, or the avatar URL contract
  - adding a surface that shows who authored or owns something
---

# Avatars

Agents and people wear one identity mark: a square image the owner uploads or generates, or
initials when there is none. No call site branches on Agent versus human.

## Contract

`packages/haus-api/src/avatar.ts` owns the media types, the 256-pixel square, the 512 KiB limit,
and the id format. Clients resize before upload and the Server checks size and the magic signature
again. The original is never stored.

Every record that can wear an avatar exposes `avatarUrl: string | null`. Call sites drop it into an
`<img src>` and never see an avatar id, media type, or bytes.

## Storage

Bytes live in the `avatars` table, and `agents.avatar_id` and `users.avatar_id` point at it.
`avatar.set` carries base64 bytes on the ordinary tRPC call, because 512 KiB is far under the body
limit and needs no attachment reservation. Setting inserts the new row, repoints the owner, and
deletes the old row in one transaction, so a row exists only while something wears it.

`GET /api/avatars/:avatarId` is unauthenticated on purpose: an `<img>` cannot carry a bearer
token, ids are opaque, and every replacement mints a new id. That is also why the response is
cached as immutable for a year, and why the iPhone app keeps avatar bytes on disk without
revalidating.

The table allows up to 2 MiB so an existing Cove keeps its release-owned avatar from the retired
onboarding. Uploads stay at 512 KiB.

## Generation

Generation is one Server service (`apps/server/src/avatar-generation/`) with two ways in, and
neither is a second storage path. An Agent reaches it through `haus agent create --avatar-concept`
or `haus agent avatar --concept`. Owners and Admins reach it in the App through `avatar.generate`.
The App keeps each result as an App-local variant, and Use Avatar saves the chosen one through
ordinary `avatar.set`, so generating, retrying, or a failed save never touches the current avatar.

The service admits one request per Agent and two per Server. A Server with no image provider still
creates Agents, without an avatar. Logs never carry the concept text or image bytes.

## Rendering

`EntityAvatar` (`components/ui/entity-avatar.tsx`) is the only identity mark in the App. It wraps
the stock HeroUI `Avatar` and takes a number for slots below HeroUI's 32px floor, deriving the
radius with the box (`identityMarkRadius`). `AgentAvatar` adds the availability badge and requires
a live Agent's availability. Historical authors render `EntityAvatar` with no badge.
`getEntityInitials` is the single initials rule. `features/avatars/` owns upload for people and
Agents alike.
