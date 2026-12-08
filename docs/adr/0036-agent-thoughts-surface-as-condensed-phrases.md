---
summary: Agent reasoning surfaces as one short first-person phrase in a thought bubble on the typing strip. The runner excerpts and scrubs reasoning and tool actions, the Server phrases them with Gemini against the request the run answers, paced by workstream. Always on, never persisted.
read_when:
  - changing the typing strip's thought bubble, chat.onThought, or the agent-thought runner frame
  - changing how reasoning or tool actions are excerpted and scrubbed on the runner
  - changing which tool results ride a thought
  - changing HAUS_GEMINI_API_KEY, the thought summarizer, its SKIP rule, or its fallback
  - changing thought cadence, novelty, or how long a bubble holds
status: accepted
---

# ADR 0036: Agent Thoughts Surface as Condensed Phrases

## Context

The typing strip ([ADR 0035](0035-chat-engagement-shows-as-typing.md)) says an Agent is answering
and what kind of work it is doing, but not what it is working on. That knowledge lives in
reasoning, which is raw, long, and may quote anything the Agent read. A summarizer key cannot live
on a member's machine, so phrasing belongs to the Server.

## Decision

- **Always on.** There is no flag. Phrase quality depends on whether the Server has
  `HAUS_GEMINI_API_KEY`.
- **The runner excerpts; the Server phrases.** When a reasoning block ends, the runner
  (`apps/runner/src/thoughts/`) sends at most one `agent-thought` frame: a Codex bold title as a
  phrase, or a reasoning excerpt of at most 3,000 characters. When a real tool action starts, it
  sends a scrubbed description of at most 200 characters (a command with URLs cut to host and path
  words and secret-named values emptied, a file as its basename, a search as its query, any other
  tool as its name plus a few short scalar arguments). Full arguments never leave the runner.
- **Results only for web search.** A finished web search sends an excerpt of what it returned so a
  line can state a finding. Shell commands, page fetches, test runners, and other tools send no
  result.
- **Everything is masked twice.** Each title, excerpt, action, and result passes the
  execution-journal redactor and `maskCredentialDisclosures` before it leaves the runner. The
  Server masks again and drops a fallback line that had a credential masked.
- **Voice.** The Server phrases each frame with Gemini Flash-Lite as one plain first-person line of
  at most eight words, in the Agent's own voice about its own step, in terms of the human request
  the run is answering. It never restates the request. The model answers `SKIP` for Agent
  housekeeping (memory, inbox, claims, the Manual, drafting the reply).
- **Cadence by workstream, per request.** The first line shows as soon as one is phrased. After a
  bubble, the next frame waits a floor (15 seconds, or 10 for a finding). A new workstream or a
  finding shows when phrased. A "still" line shows only after 28 seconds without a bubble. A line
  that rewords one already shown is dropped. Frames die with their request.
- **Fallback.** Without Gemini, the Server shows the title or a local condensation of the excerpt,
  with a narrow keyword filter for housekeeping. An action has no fallback.
- **Volatile and chat-scoped.** The Server admits the frame with the same checks as an activity
  frame, writes nothing, and announces the phrase once per chat the run engages through
  `chat.onThought`. A missed thought is gone.
- **Presentation.** A speech bubble springs from the Agent's avatar in the strip and holds five to
  seven and a half seconds, scaled by word count. A repeated line extends the bubble rather than
  re-entering.

## Consequences

- Scrubbed reasoning excerpts, tool descriptions, web search results, and the first 500 characters
  of the request go to Google per call. Scrubbing removes credentials, environment values, emails,
  and paths, but not everything a page can say. Nothing is persisted. The operator accepted this.
- Reasoning can still quote a local file. A thought reaches the same people who read the Agent's
  messages, and the Agent could post that content directly, so the runner does not try to detect
  it.
- A reader of one engaged chat may glimpse a paraphrase of work for another chat the same run
  engages.
- Summaries cost about $0.09 per 1,000 thoughts. A thought can vanish when Gemini skips real work.
- Change the prompt or cadence only after the thought eval (`scripts/thought-eval-sequences.ts`
  and its case set) holds skip precision and shows no leaked tokens.
- Rejected: summarizing on the machine (key leak), folding thoughts into durable Activity, a
  Server-scoped thought stream (leaks across chats), a fixed time ladder (long silences), and a
  separate housekeeping classifier (a second paid call).
