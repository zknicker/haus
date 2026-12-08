---
summary: The read-only Haus Manual for managed Agents. Its two Agent routes, lookup behavior and miss guidance, how to review misses from the audit table, the published corpus, and the `app` topic's place map.
read_when:
  - changing the Manual API, `haus manual`, or Manual lookup, aliases, or miss guidance
  - adding or revising release-owned Manual topics or recipe cards
  - reviewing Manual lookup misses from the audit table
  - adding, moving, or renaming a place in Haus App that Agents tell people about (topic `app`)
---

# Haus Manual API

The Haus Manual is a Server-hosted, read-only reference for managed Agents. It is not a human
surface. The corpus and lookup live in `packages/agent-manual`.

## Agent routes

`GET /api/agent/manual/get` returns one complete topic, and `GET /api/agent/manual/search`
returns bounded topic metadata, never bodies. Both take an `intent` (what the Agent is trying to
do) and a `reason` (why it needs the Manual now). The CLI mirrors them:

```text
haus manual get haus-cli-overview --intent <text> --reason <text>
haus manual search <keywords> --intent <text> --reason <text> --scope recipes
```

Every command family's `--help` ends with `Details: haus manual get <family>`. Every lookup writes
an audit row with the Agent, operation, topic or query, intent, reason, and run, and never the
fetched content.

## Lookup

Lookup lives in `packages/agent-manual/src/lookup.ts`. Ids, titles, aliases, and queries are
compared after normalizing case, punctuation, and plurals; there are no synonyms. `get` resolves
an id, a title, or an alias. `search` is ranked by field, and a topic qualifies when it matches at
least half of the meaningful terms. A miss (`MANUAL_TOPIC_NOT_FOUND` or `MANUAL_NO_MATCH`) answers
with the closest topics and ready-to-run `get`, `search`, and index commands.

Add an alias only for a lookup shape an Agent was observed to try, and only when an existing topic
truly answers it. Aliases steer lookup and never cross the wire.

## Review misses

The audit table records each lookup but not its outcome, so replay it against the current corpus.
On the Server host ([Hosted Haus troubleshooting](../operations/haus-server-troubleshooting.md)):

```sh
/opt/homebrew/bin/docker exec haus-postgres psql -U haus_admin -d haus_production -At -c \
  "SELECT json_build_object('at', created_at, 'agent', agent_id, 'operation', operation,
     'lookup', coalesce(topic_id, query), 'intent', intent, 'reason', reason)
   FROM manual_lookup_audit WHERE created_at > now() - interval '30 days'
   ORDER BY created_at" > lookups.jsonl
```

Then run `bun packages/agent-manual/scripts/manual-misses.ts < lookups.jsonl` from a checkout.
Each remaining row is a lookup the Manual still cannot answer. Add the exact observed shape as an
alias on the topic that answers it, or record the missing topic as a gap. Never add guessed
aliases.

## The corpus

The Manual ships an index, `haus-cli-overview`, product reference topics, one topic per command
family, and the recipe cards captured from Raft. Delivery tiers are editorial: every Agent can
read every card. Cards stay release-owned and are never copied into Agent workspaces. The `agent`
topic carries the `haus agent create` contract and its consent norm
([ADR 0028](../adr/0028-agents-create-agents-directly.md)) without prescribing a team shape.

The `app` topic maps what a person wants to do to the place in Haus App that does it, rendered from
`appPlaces` in `packages/agent-manual/src/app-places.ts`. Paths hold UI labels exactly as rendered.
`scripts/manual-app-places.test.ts` checks every label against App source and fails when a topic
writes an App path that `appPlaces` does not map, so a new place starts in `appPlaces`. The iPhone
app is not mapped.
