---
status: accepted
summary: An Agent's MEMORY.md is an index of standing preferences, active context, and one-line pointers that say when to read each note, never the note's content; notes/ keeps one file per subject of around 4 KB. The delivery cap rises from 8,000 to 16,000 characters, with a one-line warning past 12,000 that names the moves and a loud rewrite-now notice past the cap. A short tidy pass, seeded from Anthropic's consolidate-memory phases, runs as its own run when the session compacts or the warning first fires, at most once a day per Agent, with no diff UI; Drive keeps the history. Amends ADR 0052 decisions 4 and 5. Accepted 2026-12-01.
read_when:
  - changing the memory section of the Captain prompt, MEMORY.md's shape, or what belongs in notes/
  - changing the MEMORY.md cap, the warning size, or the notices in the memory block
  - changing the memory tidy pass prompt, its triggers, its frequency, or what it shows people
  - proposing any other background pass over an Agent's memory
---

# ADR 0065: Memory Is an Index, and a Tidy Pass Keeps It One

## Status

Accepted 2026-12-01. Amends [ADR 0052](0052-memory-is-one-capped-file-and-heartbeats-retire.md)
decisions 4 and 5. Heartbeats, dreams, and their records and UI stay retired.

## Context

- **Piper.** Piper's `MEMORY.md` sat at the 8,000-character cap for days. 59% of it was "Standing
  Preferences and Directives" (her `AGENTS.md` and `WORKER.md` were empty, so rules people set
  landed in memory), and 95 of 111 edits measured length. To fit, she squeezed words and spacing
  (spaces fell from 11.5% to 9.3% of the text). The file rode the turn input after every edit and
  survived compaction, and her briefs to crew grew squashed with it (12.6% spaces to 2.0%). The
  prompt's template asked for "terse imperative lines" in Standing Preferences.
- **The cap replaced the tidy job, and nothing did it.** ADR 0052 retired the nightly dream for
  cost and for the DM leak in its diffs, and said the cap would keep memory small. A silent cut
  at the cap teaches the Agent to compress; it does not teach it to move detail out.
- **Prior art.** Claude Tag cuts `MEMORY.md` past 16 KB and asks for "standing instructions and
  one-line pointers that say when to read each file", one file per subject under 4 KB, the rule
  and its reason, and superseded notes edited in the same write. Claude Code calls `MEMORY.md` "an
  index, not a memory". Anthropic's consolidate-memory skill, Letta's reflection on compaction,
  and OpenAI's end-of-session pass all keep a separate consolidation pass beside in-work edits.
  Raft targets 16 KB for its index.

## Decision

1. **MEMORY.md is an index.** It holds who the Agent is, standing preferences, its active
   context, and one-line pointers that say when to read each note, never the note's content.
   Rules people set live in `AGENTS.md` (and `WORKER.md` for Tasks), not memory. The template
   keeps its headings (Role, Standing Preferences, Active Context, Key Knowledge) and drops
   "terse imperative lines".
2. **notes/ keeps one file per subject.** Around 4 KB each, stating the fact or rule and its
   reason rather than the story, edited or removed in the same write when superseded, with no
   dated logs. A note earns its place when a fresh session would otherwise have to ask again and
   it will still be true in a month.
3. **16,000 characters, with an early warning.** The memory block delivers up to 16,000
   characters (`memoryCharacterCap`). Past 12,000 (`memoryWarningCharacters`) the file arrives
   whole with a one-line notice naming the moves: move detail into a note, merge or drop stale
   lines, and do not shorten words. Past the cap the file is still cut at the last full line as
   a last safety, and the notice says so and asks for a rewrite now.
4. **A tidy pass runs as its own short job.** Its prompt (`renderMemoryTidyPrompt`) follows the
   consolidate-memory phases: take stock, consolidate (durable over dated, merge overlaps,
   absolute dates, drop what is easy to re-find, move rules people set into `AGENTS.md`), and
   tidy the index (one line per entry, under the warning). It keeps every fact unless the work is
   finished or easy to re-find, writes plain sentences, and ends with a one-line summary.
5. **When it runs, and what people see.** The pass runs when the Agent's session compacts or
   when `MEMORY.md` first crosses the warning, at most once a day per Agent, and never ahead of a
   real turn. It has no chat history and posts to no chat. There is no diff UI; one Activity row
   carries its summary, and Drive revisions keep the history for undo.

## Consequences

- Piper-shaped memory gets a path out: the warning names the moves before the cap, and the pass
  does them when the Agent does not.
- The DM leak stays closed. The pass writes only the Agent's own Drive files, which every member
  can already read, and shows no diff.
- A tidy costs a run on the Agent's usage. Triggering on compaction and the first warning, at
  most daily, keeps it far below the nightly dream's cadence.
- The Captain prompt grows by 195 characters for the notes paragraph.
- Memory evals that grade Standing Preferences keep working: the section heading stays.
