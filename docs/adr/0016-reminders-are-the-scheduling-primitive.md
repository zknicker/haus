---
status: accepted
summary: Hosted, Agent-owned, message-anchored reminders are the only scheduling primitive. The Server fires them while machines are offline, a fire writes nothing to the transcript, and an optional script is opaque data that only a machine runs.
read_when:
  - changing reminder scheduling, cadences, fires, script payloads, or run history
  - changing how agents are woken for scheduled work, or adding any recurring-work surface
---

# ADR 0016: Reminders Are the Scheduling Primitive

## Context

Haus had a cron automations product with agent-turn and system-event modes beside reminders. Two
time primitives meant two vocabularies, two tables, and two prompt sections for the same job.

## Decision

`haus reminder schedule`, `list`, `snooze`, `update`, `cancel`, and `log` are the reminder
vocabulary. A reminder is owned by the Agent that set it and anchored where the Agent answers
when it fires. The Server persists and fires it, so it fires while the Agent's machine is
offline.

- A fire records the fire and queues an inbox item for the owning Agent only. It writes nothing
  to the transcript; the Agent's reply names the reminder as its cause
  ([ADR 0026](0026-automation-provenance-rides-the-agents-message.md)).
- Calendar cadences (`daily@HH:MM`, `weekly:days@HH:MM`) resolve in an explicit zone the Agent
  reads from the requester ([ADR 0040](0040-agents-resolve-human-timezones-explicitly.md)).
  `every:` intervals and one-shots use explicit instants. A late schedule fires once and
  advances from now.
- An optional script is opaque delivery data. The Server validates its type and 16 KiB size and
  stores it, but never interprets or runs it. A Computer runs it, and bounded output reaches the
  Agent on the wake, not as a Chat message.

## Consequences

- There is no cron product and no generic scheduler, outbox, or acknowledgment framework.
- Owners and Admins inspect an Agent's reminders from its profile. Creation and editing stay
  Agent-authored.
- A fire the Agent does not answer shows only in the reminder's run history.
- Reminders, Triggers, Tasks, and Issues stay separate: a time to wake, an outside event to wake
  on, an agent session, and a backlog card.
