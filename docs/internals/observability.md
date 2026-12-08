---
summary: Logs, OpenTelemetry traces and metrics, what telemetry may carry, how the runner's turn span reaches the Server's exporter, and how to confirm a run's execution journal synced.
read_when:
  - adding telemetry, logs, spans, metrics, or operational diagnostics
  - changing the runner's turn span, its trace context, or the Server relay that re-exports it
  - configuring an OTLP collector
  - confirming a run's execution journal reached the Server, or checking the runner's journal resend pass
---

# Observability

Telemetry is operational evidence, not the product record. To debug production, read the durable
records first: Agent turn records, the delivery ledger, synced execution journals, and the Server
and runner logs ([Hosted Haus troubleshooting](../operations/haus-server-troubleshooting.md)). The
Agent Activity and Turn Details UI shows exact messages, silent completion, tokens, and outcome.

## Exporters are off unless configured

`@haus/effect` owns exporter setup, privacy filtering, and shutdown for the Server and Computer
Effect runtimes. With no `OTEL_EXPORTER_OTLP_ENDPOINT` (or signal-specific endpoint), telemetry is
a local no-op with no network I/O. `OTEL_SDK_DISABLED=true` turns it off explicitly. Development,
production, and released Computers all run with no exporter configured. To inspect traces locally,
point the endpoint variables in `.env.schema` at any OTLP/HTTP collector. Telemetry failure never
changes Agent-turn behavior.

## What telemetry may carry

- Span attributes come only from the closed set in `packages/effect/src/telemetry-attributes.ts`.
  Never attach prompts, messages, MCP arguments or results, file contents, URLs, tokens, arbitrary
  errors, or user labels. Add an attribute only for a concrete operational question with known
  cardinality and sensitivity.
- Every instrumented operation emits `haus.operation.count` and `haus.operation.duration`, with
  only `operation` and `outcome` (`success`, `failure`, `interruption`) as dimensions. An Agent
  that finishes without posting is a success. Never change an existing metric's unit; add a new
  instrument instead.
- A failed `haus.mcp.operation` carries `haus.failure.kind`, a closed enum that separates upstream
  rejections from transport loss without recording upstream text.
- Each process sets `service.instance.id` as a resource attribute, never as a metric label.

Use `withTelemetrySpan` for a meaningful operation inside an Effect program,
`instrumentOperation` for periodic health checks, and `tracePromise` only at a real Promise
boundary. Do not log arbitrary output as span events.

## Trace context

Server commands carry only a strict W3C `traceparent`. It is execution context, so never persist
it in Chats, messages, Agent history, or journals. Receivers reject malformed context and start a
new trace when it is absent.

The runner opens one turn span per run as a child of the start frame's context, so each run gets a
fresh span. Its MCP client sends that span's `traceparent` to the Server's MCP routes, so MCP spans
are the turn's children. The Agent cannot set those headers, because the `haus` proxy rebuilds
every forwarded request's headers. Third-party MCP servers never receive internal trace headers.

Do not force a Trigger fire and the later inbox drain into one parent chain. Retries and drains of
several causes make that link ambiguous.

## Runner turn spans

The runner has no exporter and no telemetry credential. After a turn settles it sends one
`runner-turn-span` frame (`packages/haus-api/src/runner-turn-span.ts`) up its authenticated socket,
and the Server re-exports it as `haus.agent.turn` under `service.name` `haus-runner`. The frame
carries ids, counts, outcome, tokens, and [turn timings](#agent-turn-timing), and never content.

The frame names no trace. The Server stamps trace id, parent, and sampling from its own record of
the dispatch (`apps/server/src/runner/dispatched-turn-traces.ts`), so a runner cannot place a span
in another run's trace. That record is in memory: six hours, 10,000 runs, first dispatch wins, and
a Server restart loses spans of runs dispatched before it. A span is accepted once and only when
its Agent and Server match the dispatch.

Telemetry never slows a turn. The span goes out after the summary, never queues while the Server
is unreachable, and drops when the socket already buffers 1 MiB. The relay records the operation
metrics itself, under the Server's resource, so they count even when no trace exporter runs.

## Agent turn timing

`apps/runner/src/turn/turn-timings.ts` takes `haus.turn.*` milliseconds from run start for both
harnesses. Read them with these rules:

- A missing field means the boundary was not observed, never zero.
- Phase durations overlap the cumulative milestones. Do not sum them.
- A first or last send does not prove an answer is complete, because acknowledgments are ordinary
  sends. Held, refused, and ambiguous sends produce no send timing.
- `haus.turn.done_chats` below `haus.turn.sent_chats` counts Chats left typing until turn end
  after an answer without `--done`.
- `haus.reasoning.effort` is what the runner asked for, not proof of what the provider did.
- None of them measure App rendering or provider-side queueing. Execution journals hold the tool
  detail.

## Execution journal sync

Every run's journal lands in PostgreSQL ([ADR 0048](../adr/0048-execution-journals-sync-to-the-server.md)).
To confirm one run:

```sql
select j.run_id, j.run_started_at, j.updated_at,
       j.outline is not null as outlined,
       (select count(*) from agent_execution_journal_records r
         where r.server_id = j.server_id and r.agent_id = j.agent_id
           and r.run_id = j.run_id) as records
from agent_execution_journals j
where j.run_id = '<runId>';
```

A settled, fully synced run has `outlined = true`. A running run has records and no outline.

On the runner (`apps/runner/src/journal/`), a synced run has a `<runId>.uploaded` marker beside its
journal under `<HAUS_RUNNER_DATA_DIR>/agents/<agentId>/runtime/execution-journal/`. On each connect
the runner resends every unmarked journal younger than 30 days, newest first, one run at a time.
It has caught up when every recent journal has its marker. Refused runs and failed passes log to
stderr with a `[haus]` prefix. Per-Agent check:

```sql
select agent_id, count(*) as runs, min(run_started_at) as oldest, max(updated_at) as last_sync
from agent_execution_journals where server_id = '<serverId>' group by agent_id;
```

## Hosted MCP processes

`haus.hosted-mcp.lifecycle` and `haus.hosted-mcp.request` measure connector startup and private
transport. `/healthz` exposes connector readiness and restart counts. Child process output is
discarded. See [Hosted MCPs](../operations/hosted-mcp.md).
