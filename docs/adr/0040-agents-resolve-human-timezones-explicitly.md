---
summary: Instants stay UTC and each viewer sees their own zone. Every human has a timezone preference that rides their message headers as sender_tz and shows in people lookup. Agents pass the requester's zone explicitly when scheduling a calendar reminder, whose first fire is always a slot of its cadence.
read_when:
  - changing how a human's timezone is captured, stored, edited, or shown to Agents
  - changing reminder timezone resolution, first-fire derivation, or off-slot rules
  - proposing a Server-wide default zone or inferring a requester's zone
  - changing the inbox header's `time=` or `sender_tz=` fields
status: accepted
---

# ADR 0040: Agents Resolve Human Timezones Explicitly

## Context

An Agent scheduled `weekly:mon@15:57` in UTC with a correct first fire of 19:57 UTC. The human, in
US Eastern, meant 3:57 PM Eastern, so every later fire landed at 11:57 AM Eastern. Haus stored no
human timezone, and the Server accepted a first fire and a cadence independently. Evals also
showed Agents answer "can we do 3pm?" in UTC when no lookup is involved.

## Decision

- **Instants are UTC.** Every stored instant is UTC; each viewer sees their own zone.
- **Each human has a timezone** (`users.timezone`, a canonical IANA name; offsets are refused).
  The App and iPhone report the device zone on sign-in, which fills it only while it is blank.
  After that it changes only when the human edits it in Settings. Haus never prompts.
- **Agents stay on UTC home time.** There is no Server-wide default zone and Haus never infers a
  zone.
- **A human sender's zone rides the header.** `time=` is printed as explicit UTC on every inbox and
  CLI line. `sender_tz=` follows it only for a human with a saved zone.
- **The Agent resolves the zone when scheduling.** People lookup shows each human's zone. The Agent
  passes the requester's zone as `--timezone`, asks when it is unknown or people disagree, and
  states the zone back when confirming. The guidance lives in the reminder command's help, its
  missing-timezone error, and the Manual's reminder topic.
- **A calendar first fire is a slot.** `daily@` and `weekly:` require an explicit timezone. The
  Server derives the first fire from the cadence and refuses a supplied fire time that is not a
  slot. Snooze is the one deliberate off-slot fire. A calendar repeat stores its wall-clock rule
  and zone, so each fire recomputes the next instant across DST.
- **Receipts restate the agreement:** the cadence with its zone and the next fire as wall clock in
  that zone, plus the UTC instant.

## Consequences

- A calendar schedule without a timezone is refused rather than defaulting to UTC.
- Humans who never reported a zone show `timezone: unknown` in lookup, and the Agent asks.
- Rejected: Server inference (the triggering message is often not from the person the reminder is
  for), and Raft's model of storing zones without exposing them to Agents.
