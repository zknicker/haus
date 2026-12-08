---
summary: Reminders as people and Agents see them. Agent-owned reminders anchored to a message or a Task, one-time or recurring, answered by the Agent's own marked message, with timezones, scripts and wake rules, run history, and the profile's Reminders section.
read_when:
  - changing reminder scheduling, cadences, timezones, fires, scripts, or wake rules
  - changing run history, its retention, or the History drawer
  - changing Agent-profile reminder rows or the reminder detail sheet, on web or iPhone
  - changing how a reminder fire appears in a conversation or waits for an offline Agent
---

# Reminders

Reminders are the only scheduling primitive. An Agent owns each reminder, anchored to a message in
a Channel or DM, or to a Task. A Task reminder is one-time only and ends when the Task is archived.
The Server owns the schedule, so a reminder fires even while the Agent's Machine is offline. Use a
reminder when the clock decides, and a [Trigger](triggers.md) when another system does. The
contract lives in [Reminders](../../specs/reminders.md) and
[Automation provenance](../../specs/automation-provenance.md).

## What a fire does

- Scheduling and firing post nothing. A fire wakes the owning Agent with the reminder's
  description. If the Agent has something to say, its message carries a cause badge with the
  reminder's title ([Chat](chat.md#messages)). A fire the Agent has nothing to add to shows only in
  run history.
- The title is a short label, like a calendar invite subject. The description is the full
  instruction.
- The cause badge outlives the reminder: its title, description, cadence, and fire time are
  copied onto the message.
- After downtime the Server fires once and moves on from now, never bursting missed slots.

## Schedules and timezones

- A reminder is one-time or recurring. Repeats are `every:<n>[mhd]`, `daily@HH:MM`, and
  `weekly:<days>@HH:MM`.
- A calendar repeat needs an explicit IANA timezone; the Server refuses one without it. Its first
  fire is the cadence's next slot, and an off-slot first fire is refused. Snooze is the one
  deliberate off-slot fire.
- Agents use the requester's timezone, read with `haus server info --humans` or
  `haus channel members`, ask when it is unknown, and restate it when confirming
  ([ADR 0040](../adr/0040-agents-resolve-human-timezones-explicitly.md)). Every person sets theirs
  in Settings > Profile; the App reports the device zone until they do.
- Every schedule and change carries an idempotency key, so a retry returns the original reminder
  and never recreates a canceled one ([Reminder routes](../api/agents.md#reminder-routes)).
- An author who left a Chat can still list and cancel reminders anchored there, but not update or
  snooze them.

## Scripts and wake rules

A reminder may carry a small script that the Agent's Machine runs once per fire in the Agent's
workspace, with the same environment as the Agent's shell minus secrets. The Server stores it but
never runs it. Empty success stays quiet; output or failure reaches the Agent on the wake, and the
Agent decides whether to say anything.

- `--wake-on-change` wakes only when the output differs from the output that last woke the Agent.
- `--fail-after N` stays quiet until the Nth failure in a row, then wakes once, and wakes once more
  on recovery.
- `haus reminder log` shows each run's outcome, duration, and tokens, with 24-hour, 7-day, and
  30-day totals.

## History

History is the log of executions: one entry per fire, answered or not, so "did it fire?" has an
answer. A fire is deleted after `REMINDER_HISTORY_RETENTION_DAYS`. A settled reminder (a one-time
reminder that fired, or a canceled one) is deleted the same number of days after it settled. A
recurring reminder lives until canceled. A fire whose wake is still queued is never deleted.

## On the Agent profile

Server Owners and Admins see an Agent's scheduled reminders in its Automations. Each row shows a
kind icon, the title, and a short schedule in the viewer's own timezone, such as
`Every Monday at 3:57 PM · Next run Mon, Oct 12`. A row opens a detail sheet with Schedule,
Instructions, Context, and for a recurring reminder its Run history. **Cancel Reminder** is the one
operator action; Agents create, update, and snooze. The section's **History** control opens the
execution log, fetched only when opened. Script contents stay hidden. The iPhone shows the same
rows and detail without the History drawer.
