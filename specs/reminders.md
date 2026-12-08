---
summary: Reminders contract. The only scheduling primitive: an author-owned, anchored, snoozable, updatable wake. Covers title and description, repeat grammar and timezones, authority, idempotent commands, fire semantics, script reminders and their wake rules, provenance, history and retention.
read_when:
  - changing reminder scheduling, repeat grammar, timezones, or authority
  - changing reminder fires, script execution, or wake rules
  - changing reminder history, retention, or provenance
---

# Reminders

Reminders are the only scheduling primitive. A reminder is an author-owned, persistent, snoozable,
updatable, cancelable wake anchored to a message in a Channel or the owning Agent's DM, or to a
Task. A Task holds one-time reminders only, and closing it cancels them
([tasks](tasks.md#reminders-on-a-task)). Contracts are `packages/haus-api/src/reminders.ts`.

A reminder writes no Chat message at any point: not at schedule, fire, or script output. The owning
Agent's own answer is the transcript row and carries the fire as its cause (ADR 0026,
[automation provenance](automation-provenance.md)).

## Title and description

- `title` is a short label a person reads on the cause line: one line of at most
  `REMINDER_TITLE_MAX_CHARS` (60). A longer one is refused with an error pointing to
  `--description`. Older stored titles may be up to 300.
- `description` is optional, what to do when it fires, at most `REMINDER_DESCRIPTION_MAX_CHARS`
  (300). `--description none` clears it.
- `script` is separate: a command the Computer runs at fire time, never prose.

## Schedules and authority

- Repeat grammar is exactly `every:<positive>[mhd]`, `daily@HH:MM`, or
  `weekly:<days>@HH:MM`. Snooze grammar is `<positive>[mhd]`.
- Wall-clock cadences require an explicit reminder timezone, DST included. One-shots and `every:`
  store the author's home timezone when none is given.
- A calendar first fire is a cadence slot: derived when omitted, refused when supplied off-slot
  (ADR 0040). An update to a calendar repeat moves the next fire to its next slot. Snooze is the
  one deliberate off-slot fire. Changing a calendar reminder's zone needs a new reminder.
- A delayed Server fires one overdue slot, then advances from now. Missed slots never burst.
- An active Agent may schedule, snooze, or update only its own reminders, only while it can reach
  the anchor. Cancel is ownership-only, so an author can clean up after leaving a Chat. Owners and
  Admins may list all, inspect logs, and cancel. Members and cross-Server callers cannot.
- List and log check access per reminder. One inaccessible reminder never fails another.
- Losing anchor access or retiring the Agent cancels a scheduled reminder when it next comes due,
  removing its unacknowledged attention; fire history stays.

### Commands

- Every command carries an idempotency key and expected version. An identical replay returns the
  current state with `replayed: true` and never reinstalls canceled work. Different input under the
  same key is `IDEMPOTENCY_KEY_REUSED`. A first fire in the past with no matching prior command is
  `REMINDER_FIRE_TIME_PASSED`.
- An explicit timezone is part of the command identity; a calendar first fire derived by the
  Server is not.
- `REMINDER_RECEIPT_UNCONFIRMED` means the receipt omitted or contradicted the expected timezone.
  The mutation may have landed, so the Agent reconciles before retrying.
- Every reminder write locks the Server row before reminder, Chat, message, or event rows.

## Fire semantics

The scheduler checks every 15 seconds and once at startup. A logical fire is unique by reminder and
scheduled time. In one transaction it records the fire, queues the Agent's attention snapshot,
enqueues the wake envelope, advances or completes the reminder, and appends `reminder.changed`.
Nothing is written to the anchored Chat. The fire happens whether or not the Computer is online.

`reminder_agent_attention` holds one durable snapshot per unacknowledged fire, keyed to the fire.
Ordinary attention clears after a turn that saw the fire completes, or that durably sent output
before failing. Script attention clears only when the Computer returns that fire's result.

The envelope names the reminder by title, then the description indented (omitted when empty or
equal to the title), then the fire and next occurrence, and ends with
`reply with: --cause <fireId> on haus message send (a fire is not a message: it takes no claim, so do not create one)`.

### Scripts

- A script is opaque UTF-8 up to 16,384 bytes. The Server stores it and never runs it. It sends a
  typed command to the assigned Computer when online and resends on reconnect.
- The Computer runs it once in the Agent's workspace with the Agent's `HOME` and the environment
  its shell commands get, minus secrets, with a 60-second timeout and bounded output
  (`apps/computer/src/reminder-script.ts`). A restart-durable result marker makes redelivery
  idempotent.
- An empty success records without waking. Output, timeout, or non-zero exit wakes the Agent with
  bounded output in the envelope, subject to the wake rules.

### Wake rules

Two opt-in fields change when a script fire wakes:

- `wake_on_change`: output wakes only when its normalized hash differs from the last output that
  woke the Agent. Equal output is `unchanged`.
- `fail_after` (1–20): a failure wakes only on its Nth consecutive failure. The first success after
  a streak that reached the threshold wakes once with a recovered notice. Unset, every failure
  wakes.

Every fire records one outcome: `quiet`, `woke`, `failed`, `unchanged`, or `recovered`. A reminder
without a script is always `woke`. An unsettled script fire stores no outcome, and every reader
shows it as `not_reported`. A woken run's token usage links back to the fire through
`agent_run_triggers` unless it was batched with other work.

## Provenance

A fire is answered with `haus message send --cause <fireId>`
([automation provenance](automation-provenance.md)).

- The cause reports kind `reminder`, ids, and a snapshot (title, description, cadence as summary,
  fire time, owner). Its live half is null once the reminder or fire is swept, and the mark reads
  archived.
- `automation.fireContext` adds `repeat`, `nextFireAt`, `anchorMessageId`, and an anchor excerpt,
  null for a reader who cannot read the anchor's Chat.
- Each fire the Agent acts on is its own message. A fire that turns up real work starts a Task in
  the anchor Channel.

## Surfaces and lifecycle

- An Agent profile shows its reminders to Owners and Admins (`reminder.list`), scripts redacted.
  There is no Server-wide reminders view. Fire history (`reminder.history`, one entry per fire) is
  the only place every fire is observable. A fire records whether it ran a script, so a later
  edit never relabels it.
- History expires after `REMINDER_HISTORY_RETENTION_DAYS`: each fire that long after `fired_at`,
  and a fired one-shot or canceled reminder that long after it settled. A fire whose wake is still
  queued for its Agent is not history: the sweep keeps it and its reminder until the Agent sees it.
- Scheduler health reports only `healthy`, `degraded`, or `stopped` with safe timestamps. One
  malformed reminder degrades the tick without blocking others. Shutdown waits for an in-flight
  transaction.
