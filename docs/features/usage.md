---
summary: Where people read Agent token volume and plan capacity. The Settings → Usage dashboard, how tokens are counted, the daily rollup, and plan windows on model connections.
read_when:
  - changing the `stats` router or how clients read usage
  - changing the Usage dashboard, its filters, totals, chart, or Agent colors
  - changing how turn token counts are reported, counted, or rolled up
  - changing plan capacity shown on Settings → Models
---

# Usage

## The Usage dashboard

Settings → Usage (`/s/:slug/settings/usage`) shows processed-token volume across the Server's
Agents over 7, 30, or 90 days. An Agent scope picker and the other filters live in the URL, so a
narrowed view can be shared and cleared.

- Four totals lead, each a distinct fact: **Processed** (input plus output), **Fresh input** (input
  not served from cache), **Output**, and **Cache hit rate** (cache reads over input).
- The daily chart stacks one series per Agent. The four Agents with the most volume are named and
  the rest fold into **Other**. An Agent's color follows its place in the Server's Agent list, not
  its volume, so with four or fewer Agents a color never changes between views.
- A configuration grid breaks volume down by Agent, runtime, and model.

## How tokens are counted

The reporting unit is Agent × runtime × model, with input, output, cache-read, and cache-write
counts. Input includes cached input; cache reads and writes break input down and are never added
again. Processed tokens are input plus output. The runner reports each completed turn's counts, and
a turn with no reported usage stays unknown. An idle compaction counts as the Agent's own turn
([Context management](context-management.md#compaction)).

The Server keeps a daily UTC rollup keyed by Server, date, Agent, runtime, and model
(`apps/server/src/postgres/schema/agent-token-usage-daily.ts`), updated in the same transaction as
each turn summary. Reads scan the rollup instead of every turn; the turn summaries stay the audit
source. Prompts, transcripts, and raw provider events never reach the Server.

## API

The `stats` router has two member reads. `stats.live` returns the Server's token usage and each
Computer's last stored plan-usage snapshot, readable while the Computer is offline. `stats.agentUsage`
returns one Agent's slice in the same token shape. Shapes live in `packages/haus-api/src/stats.ts`
and the reads in `apps/server/src/server-operations/computer-usage.ts`.

## Plan capacity

Settings → Models lists plan accounts with what is left of each 5-hour and weekly window and the
soonest reset, as the runner or the last Claude turn last read them. Nothing shows until a reading
lands, or once the last one is six hours old. SuperGrok and API-key connections show none
([Plan capacity](../../specs/model-connections.md#plan-capacity)).
