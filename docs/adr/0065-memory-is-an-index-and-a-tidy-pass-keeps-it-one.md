---
summary: An Agent's MEMORY.md is one capped index of standing preferences, active context, and one-line pointers to notes. The runner delivers it in the turn input when it changed, up to 16,000 characters with a warning past 12,000. A short tidy pass runs on compaction or the first warning, at most daily. Heartbeats and dreams are retired.
read_when:
  - changing the memory section of the Captain prompt, MEMORY.md's shape, or what belongs in notes/
  - changing how MEMORY.md reaches a turn, the cap, the warning size, or the memory notices
  - changing the memory tidy pass, its triggers, or what it shows people
  - proposing heartbeats, dreams, or any other background pass over an Agent's memory
status: accepted
---

# ADR 0065: Memory Is an Index, and a Tidy Pass Keeps It One

## Context

Heartbeats and nightly dreams cost a run every few hours per Agent, and dream diffs leaked DM
content. They were retired, and a cap was meant to keep memory small. It did not: one Agent's
`MEMORY.md` sat at the old 8,000-character cap for days, 59 percent of it rules people had set,
and to fit she squeezed out words and spacing until her crew briefs were squashed too. A silent cut
teaches compression, not moving detail out. Claude Code calls `MEMORY.md` "an index, not a
memory," and Anthropic's consolidate-memory skill keeps a separate consolidation pass beside
in-work edits.

## Decision

1. **One file, delivered when it changed.** `MEMORY.md` lives in Drive
   ([ADR 0054](0054-drive-holds-what-agents-know-and-follow.md)). The runner delivers it in the
   turn input when it changed since the session last saw it, with a receipt, and after compaction.
2. **MEMORY.md is an index:** who the Agent is, standing preferences, active context, and one-line
   pointers that say when to read each note. Rules people set live in `AGENTS.md` (or `WORKER.md`
   for crew), not memory.
3. **notes/ keeps one file per subject,** around 4 KB, stating the fact and its reason, edited in
   the same write when superseded, with no dated logs.
4. **16,000 characters, with an early warning.** Past 12,000 the file arrives whole with a
   one-line notice naming the moves: move detail into a note, merge or drop stale lines, and do not
   shorten words. Past the cap it is cut at the last full line and the notice asks for a rewrite
   now.
5. **A tidy pass runs as its own short job,** following the consolidate-memory phases: take stock,
   consolidate, and tidy the index under the warning. It keeps every fact unless finished or easy
   to re-find and ends with a one-line summary.
6. **When it runs:** when the session compacts or `MEMORY.md` first crosses the warning, at most
   once a day per Agent, never ahead of a real turn. It posts to no chat. One Activity row carries
   its summary, and Drive revisions keep history for undo.
7. **No heartbeats and no dreams.** Nothing else runs over an Agent's memory on a schedule.

## Consequences

- The warning names the moves before the cap, and the pass does them when the Agent does not.
- The DM leak stays closed: the pass writes only the Agent's own Drive files and shows no diff.
- A tidy costs a run, far below the old nightly cadence.
