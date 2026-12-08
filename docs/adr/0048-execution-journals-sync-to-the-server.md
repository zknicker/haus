---
summary: Agent work has two projections. Activity is a small semantic catalog the Server keeps durably. The execution journal is redacted detailed evidence that the runner uploads while a run runs; the Server stores it for 30 days and every reader reads only Server records. Readers of a Task chat may read that Task's journal.
read_when:
  - changing execution journal sync, storage, retention, redaction, or reads
  - changing `agent.executionJournal`, `agent.executionOutlines`, or `agent.onExecutionJournal`
  - changing the semantic Activity catalog or how tool calls map into it
  - deciding whether the Server may request anything from a user's machine
status: accepted
---

# ADR 0048: Execution Journals Sync to the Server

## Context

People need two views of Agent work: a safe summary of what an Agent did, and full tool evidence
for debugging. Evidence used to live only on the executing machine and was read through a live
relay, so it vanished whenever the machine slept, and the Server had to send queries to a user's
machine. Claude Code Remote Control shows the alternative: the executor pushes its record to the
hosted service, and readers read only the hosted copy.

## Decision

- **Two projections.** Activity is semantic metadata: known tool identities mapped into a small
  category catalog (reading files, running a command, searching the web, and so on), with a
  generic fallback. The Server persists it and projects it into Activity History. The execution
  journal is the detailed evidence: tool inputs, outputs, and reasoning.
- **The executor pushes; the Server stores.** The runner writes each run's journal
  (`apps/runner/src/journal/`) and uploads every durable write as
  `agent-execution-journal-records` frames of at most 1 MiB and 2,000 records, each with a growing
  per-run sequence. An `open` record replaces everything before it. The Server checks the Agent,
  stores records idempotently, acks the last sequence, and announces `agent.onExecutionJournal`,
  throttled per run. Reads replay stored records with the shared `@haus/api` reducer.
- **The Server never asks a machine for evidence.** There is no relay. A read returns `available`
  or `missing`.
- **Redaction happens before upload:** known secret values, token shapes, credentials in headers,
  URLs, and query strings, and secret-named keys, flags, and assignments. Workspace and home paths
  are relativized.
- **The on-disk journal is the outbox.** Unacked frames resend after a reconnect, and on every
  connect the runner resends each unsynced journal younger than 30 days.
- **Outlines ride the upload,** so `agent.executionOutlines` is one Server read.
- **Retention is 30 days** after the run started, enforced by an hourly sweep.
- **Access.** Captain journals are Owner and Admin only. Anyone who can read a Task chat may read
  that Task's journal, so the Task chat shows its run steps inline
  ([ADR 0062](0062-tasks-are-agent-sessions-issues-are-the-backlog.md)). Captain chats and channels
  show no execution rows.

## Consequences

- Detail survives the executor going offline. A run that has not synced reads `missing`.
- Postgres holds redacted tool evidence. Redaction beyond known values is best effort.
- This diverges from Raft, which keeps evidence on the machine.
- Rejected: caching relay answers (still queries the machine), uploading once at settlement (live
  turns need a relay, long turns make huge frames), and persisted sequence counters (`open`
  records already make replay order-independent).
