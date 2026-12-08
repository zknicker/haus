---
summary: The `advent.calendar` query behind "Your year in Haus". Its date gate, how its copy is chosen, what each fact approximates, its privacy rules, and its query budget.
read_when:
  - changing `advent.calendar`, `packages/haus-api/src/advent.ts`, or `apps/server/src/advent/`
  - changing how an advent fact is counted, worded, or gated by date
  - adding a durable record an advent fact should count
---

# Advent calendar API

`advent.calendar` serves "Your year in Haus" ([Advent calendar](../features/advent-calendar.md)):
one fact per door from Dec 1 to Dec 24 about the member's year on one Server, with Dec 24 as the
recap. The Server counts and writes the copy; the App paints the doors. The door order and the
wire types live in `packages/haus-api/src/advent.ts`, and each fact's query in
`apps/server/src/advent/stats/`.

## Contract

- Any member may read only their own calendar.
- `timeZone` must be a named IANA zone. A bare offset is refused with `BAD_REQUEST`, because
  PostgreSQL reads POSIX offsets with the sign inverted.
- `throughDay` is the member's local day of December, and 25 opens every door. The Server refuses
  with `FORBIDDEN` a day no place on Earth has reached yet, judged at UTC+14. A Server with
  development auth (`HAUS_DEV_STACK=1`) skips that gate.
- Only the requested doors are read. A year with nothing counted still shows one true recap tile,
  `Messages: 0`. No value is ever invented: an empty fact shows a fallback line.
- The copy is hand-written innkeeper templates in `apps/server/src/advent/copy/`, never runtime AI.
  The variant is picked by a hash of member, year, and day, so a reload never rewrites a door.

## What the facts approximate

Every fact counts the requesting member's activity in that year and zone, in live Chats they can
read (`apps/server/src/advent/year-scope.ts`). Where Haus keeps no exact record:

- "The member's Agents" are Agents they created plus Agents they keep a DM with, because turns are
  not attributed to a person. Token and turn facts read the daily usage rollup for that set.
- The channel creator is the participant whose row shares the Chat's `created_at`, because there
  is no creator column.
- "Tasks closed" counts claims the member created that reached `done` or `closed`, by
  `updated_at`.
- The largest-roster fact reads a channel's current roster, not the year's.

## Privacy

The response carries counts, `#channel` names, and display names only. Message content is read
inside PostgreSQL for the thank-you match and `agent://` mentions and never selected out. Mentions
count only in Chats the member can read, so a mention in someone else's DM never reaches them.

## Query budget

Facts drawn from the member's messages share one query in `stats/fact-readers.ts`; each other fact
is one query. Queries run one after another and never fan out across the Bun pool. The message
read probes `chat_messages_author_user_idx` once per readable Chat, so it grows with the Server's
channels, not with other people's DMs.
