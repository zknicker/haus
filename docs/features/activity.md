---
summary: The Server Activity page, its per-day event log of every Agent's turns, and the per-Agent Activity view.
read_when:
  - changing the Activity page, its rail entry, strip, or Agent filter
  - changing the per-Agent Activity view
---

# Activity

Activity shows what the Server's Agents did, as one event log. The page opens from the icon rail
([App shell](app-shell.md)) or the command menu. It lists every Agent's turns, newest first, under
day headings, with a pinned day bar. Each turn names its Agent. An Agent's own Activity view is the
same log filtered to that Agent.

- The Captain activity strip heads the page: each Captain's tokens over 7 days with a spike flag,
  and "N running" with a popover of what is happening now.
- Days without turns for the chosen Agents fold into one quiet line, such as
  `No activity · Dec 3 – Today`. The day bar follows the day in view.
- The Agent menu in the day bar narrows the page. The choice lives in the address (`?agents=`), so
  it survives a reload and can be shared.
- **Load older activity** loads one page at a time.
- Every member sees turn summaries. A turn's title stays private when its request came from a Chat
  the viewer cannot see. Step-level detail is for Server Owners and Admins.

The contract lives in [Agent Activity](../../specs/agent-activity.md#server-activity-page) and
[`agent.serverTurns`](../api/agents.md#turn-and-delivery-observability).
