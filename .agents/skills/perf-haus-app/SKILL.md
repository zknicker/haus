---
name: perf-haus-app
description: Measure and fix Haus App interaction performance on web and desktop. Use when a chat switch, profile, or other App surface feels slow, laggy, janky, pops in, or not native, or for any App perf pass, regression check, or render optimization.
---

# Perf Haus App

Slowness in the App is a render problem until a measurement says otherwise. In October 2026 the Server
answered in 5–17 ms and prefetch had the data ready; every win came from rendering less, once, and in
the first frame. So: take a **baseline**, change one thing at a time, and compare against it. Without a
before and after number, a claim is a guess.

Tools live in `scripts/perf/`, and each script's header documents its flags.

## Process

1. **Stack.** Run `scripts/perf/ensure-dev-stack.sh` unsandboxed (stack id `perf`, port base 39540),
   seed with `scripts/perf/seed-perf.sql`, and export `HAUS_PERF_BASE=http://localhost:39540`. Ready
   when `#all`, `#product` and `#automations` each hold about 400 messages.
2. **Baseline**, from the unchanged tree: `scripts/perf/build-prod-bundle.sh .perf/dist-before`, then
   `scripts/perf/sweep.sh before .perf/dist-before`. Ready when `.perf/before/summary.md` has no missing
   samples. Trust production numbers: dev is 2–3× slower and distorts where time goes. CPU×4 stands in
   for a busy laptop.
3. **Diagnose** three things, in parallel if you can: the data layer (harness `trpc`, prefetch, cache
   hits), rendering (`switch-trace.mjs`, `frames-to-visible.mjs`, `render-audit.mjs`), and whether the
   probes still match the DOM. Each ends with its top costs, in numbers and file paths.
4. **Fix** in slices that own separate files. Each proves its own win against the baseline.
5. **Review for stale data.** Kept views, patched caches and skipped refetches are where messages,
   unread counts and live runs go stale. Check the pitfalls in
   [learnings](references/learnings.md) and run the [guard tests](#guard-tests). Prove each regression
   test fails without its fix.
6. **Final sweep**: rebuild, `sweep.sh after`, then `compare.mjs` at CPU×1 and ×4. Report every headline
   metric's median and p90, including the ones that got worse. If row sizing or mounting changed, run
   `scroll-anchor-check.mjs`. Update the results file, and tighten any render budget beaten by over 20%
   (`HAUS_RENDER_BUDGET_RECORD=<file>` over 5+ runs, p90 + ~2%).

After a large App change, or before a release with one, run the guard tests and a sweep against
[the last results](references/results-2026-10.md). Then check real Electron, which renders differently
from the web: `render-audit.mjs` on a `HAUS_PERF_RENDER_AUDIT=1` bundle and `idle-network.mjs --electron`.

In dev builds, **Alt+Shift+Q** opens React Query Devtools and **Alt+Shift+R** logs the components that
render most. React's Performance Tracks show up in a `switch-trace.mjs --cold --mode trace` on the dev
bundle.

## Metrics

All times are ms from the real `pointerdown`, read on the rAF after the region matched.

| Metric | Definition |
| --- | --- |
| url | `pushState`/`replaceState` to the target route. |
| paint | Target chat's `[data-slot=chat-surface]` is the only displayed surface (`checkVisibility`) with on-screen rows, AND exactly one displayed header `h1` names the target. |
| stable | Last childList/characterData mutation in `[data-slot=app-layout-main]`, once the pane has been quiet for 300 ms. |
| TBT / long tasks | Sum of `longtask` time over 50 ms between pointerdown and stable; LoAF blocking alongside. |
| DOM mutations | Main-pane mutation records per switch. A warm switch should be a few hundred, not thousands. |
| tRPC / chunks | Batches (with procedure names) and JS/CSS chunk loads after pointerdown. |
| regions | Per-region first-seen time and every later signature change: the pop-in order of a profile. |
| frames-to-visible | rAFs from pointerdown until paint holds. 1 = the new view landed in the first frame. |

## Idle traffic

An App nobody touches should send nothing but its justified polls. Measure with
`scripts/perf/idle-network.mjs` (scenarios `channel`, `inbox`, `profile`, `hide-show`, `ws-drop`,
`offline-online`; `--serve-dist` for the prod bundle, `--electron` for the desktop App on the dev
bundle, run under `varlock run` so Electron gets its auth environment). It logs every HTTP tRPC
procedure, socket opens and closes, subscription starts, and in-place `session.refresh` calls,
then prints counts per minute over a 180 s window.

The allowlist on an idle channel, Inbox, or profile: the website build check (60 s), the Desktop
release check (10 min), onboarding and sign-in bounded polls, and one
`session.refresh` per auth credential rotation over the socket (not HTTP). Anything else
is a regression; the usual causes are reconnects (token rotation used to force one every
30–60 s) and a recovery pass that refetches a read some event stream already recovers. A real
socket drop should show one reconnect, one subscription start per stream, and one App-wide
reconnect pass — never a second pass of the same read.

Kept-alive chat views stay in the DOM while hidden, so "a fresh node appeared" detection is wrong
for warm switches; every probe scopes to the displayed target surface. Passes: **cold** = first
visit this session, **warm** = revisit; profiles add **first** (first profile this session).

## Guard tests

Run these after any change to navigation, kept views, prefetch, or cache patching:

- App e2e (`apps/website/e2e/tests/`): `chat-navigation`, `route-performance`,
  `agent-profile-performance`, `agent-live-turn`, `chat-typing`, `messaging`, `inbox-unread`.
- Unit (`apps/website/src/`): `hooks/realtime/*`, `chat-navigation-cache`,
  `query-policy-contract`, `query-polling-contract`, `start-reconciliation`,
  `agent-history-cache`, `desktop-tabs-store`, `kept-chat-views`, `kept-chat-view-invariants`,
  `transcript-render-isolation`, `use-press-navigation`.
- App e2e perf guards: `idle-silence` (after polling, socket session, or reconnect changes) and
  `render-budget` (after kept-view subscriptions, providers, or router hooks change).

Hidden kept views leave duplicate DOM; e2e locators scope to the visible surface
(`[data-slot="chat-surface"]:visible`), or they match a hidden chat's rows.

## Environment

- The sandbox reaps background processes after ~6–7 minutes. Launch stacks and run Chrome
  unsandboxed; give each stack its own `HAUS_DEV_STACK_ID` (also keeps the Postgres socket path
  under the Unix limit). Kill the perf stack when done.
- Installed Google Chrome (`channel: 'chrome'`). Playwright's bundled headless shell is
  SIGKILLed here.
- Prod bundles are served on the dev origin by route interception: the harness forwards
  session requests to the loopback-only fixture, while production code carries no fixture bypass
  (`scripts/perf/browser-session.mjs`). Chrome launches with
  `--disable-features=LocalNetworkAccessChecks`; without it the route-fulfilled page's websocket
  is blocked (`net::ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS`) and prod runs have no realtime.
- Another agent's perf stack may already own port base 39540 (`ensure-dev-stack.sh` then reports
  "already up" for the wrong checkout). Check the listener's command line, and pick a free base
  plus your own `HAUS_DEV_STACK_ID` when it is not yours.
- Seeded messages must bump `chats.last_message_sequence` (the seed does) or the next real send
  fails with "Message not sent".
- Fan-out reads wedge the dev Server's Bun SQL pool: every request hangs with all connections
  idle. Keep App prefetch to ≤2 concurrent requests; recovery is a stack restart.
- The Computer is live: Agents may answer seeded messages mid-run and add mutations. Rerun a
  sweep that shows outliers before trusting it.

## References

- [learnings.md](references/learnings.md): what worked, where it lives, and the stale-data pitfalls.
  Read before planning fixes or reviewing a perf diff.
- [results-2026-10.md](references/results-2026-10.md): last numbers and the opportunities left.
- [results-2026-10-idle.md](references/results-2026-10-idle.md): idle traffic. Read before changing
  reconnect recovery, polling or socket auth.
