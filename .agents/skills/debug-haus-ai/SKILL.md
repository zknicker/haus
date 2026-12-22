---
name: debug-haus-ai
description: Debug AI bugs and performance anywhere in Haus, including model calls, prompts, context, tools and MCP, streaming, usage, and Agent execution. Use for slow, stuck, missing, duplicate, or incorrect AI behavior, including reports from recordings. Investigate with production database records and logs, and use Luna-max Raft research when relevant.
---

# Debug Haus AI

Trace the request before blaming the prompt or the model. Not every AI call is an Agent turn: for
others, follow the owning API, stream or usage code. Layout bugs belong to the App UI workflow.

For an Agent turn, read [the Agent model](references/haus-agent-model.md) first. One Agent keeps one
session across every chat, and no fix should break that. Use the `diagnosing-bugs` skill for the
general red-green loop.

## 1. Read production first

For an outage, a 503 or a database failure, start with
[troubleshooting](../../../docs/operations/haus-server-troubleshooting.md). It covers host access.
Capture logs before any restart.

On the Server host, query as the read-only role, bounded by time and by Agent or run id:

```sh
docker exec haus-postgres psql --username haus_backup --dbname haus_production -c "<select>"
```

Agent turn records, the delivery ledger and `agent_execution_journals` (with
`agent_execution_journal_records`) hold outcomes, times and tool evidence.

- A journal with an outline has settled and synced. Records without an outline mean the run is
  still going.
- On the runner, a journal without a `<runId>.uploaded` marker is still pending. It resends on every
  Server connect for 30 days.
- A completed turn with no output and no messages means the Agent chose silence. Check the delivery
  rows to tell that from never delivered.
- A missing turn span does not mean the turn failed: a Server restart drops spans for earlier runs.

Then read the same window in `docker logs --since <window> haus-runner`, the Server's
`logs/server.log` and `logs/server.error.log`, and the deploy run if a release came just before. A
failure can happen before any journal exists.

Summarize private content, never paste it. If the host is unreachable, say so and use local evidence.

**For slowness**, separate dispatch, preparation, tools, first and last send, and settlement. A gap
between tool calls is not proof of model time. Compare only runs with the same model, effort and
session state.

## 2. Reproduce it

Pin down the Agent, the target, what it did before in other chats, the input it got, and what it did
against what it should have done. Then get one short failing command or test. Follow the ids through
send, pending delivery, dispatch to the runner, the prompt and the reply, and read real values at each
step rather than UI labels.

If you cannot reproduce it, stop at a checkpoint: the likeliest cause, how sure you are, the one fact
that would settle it and the test to run. Do not call it the cause.

## 3. Test explanations

Write three to five that could be proven wrong. For an Agent turn, always check:

- Was the request delivered, with the right target, and shown to the model exactly once?
- Did a notice bring back work that was already done, or reach the live session before stored state was
  cleaned up?
- Did a cursor move too early or too late?
- Did batching merge several targets into one?
- Was old Task metadata presented as the current request?
- Was the input right, and the model simply chose badly? Then use `tune-agent-behavior`.

**Raft partner.** When sessions, delivery, tools, context or runtime design could explain the bug,
start one read-only subagent early (`gpt-5.6-luna`, `max` effort) and keep it for the whole
investigation. You do not need to ask first. Brief it from
[Raft research](references/raft-research.md). Skip it for a plain local defect. If that model is not
available, say which one you used.

## 4. Fix and prove it

- Add a failing test at the smallest boundary that shows the real mechanism, then make the smallest
  fix. Never fix a delivery bug with a session per chat, replayed history or prompt wording.
- For a wrong-chat bug, the test keeps one session: work in chat A, then a request in chat B, delivered
  once and answered as the current one.
- Test the delivery and the input deterministically. Use an eval only for how the model then behaves,
  and never make model wording the main assertion.
- Before judging a prompt change, save the evidence and reset the Agent's session. A new channel does
  not reset it.
- Remove temporary logging. Keep new telemetry only on purpose, and never put message content in it.

## 5. Report

Lead with the cause, or the likeliest one and what is missing. Then the fix, the proof, the production
window and run ids you read, and what you could not check. Keep evidence and inference apart, and call
a Raft comparison a timing result only if you measured it.
