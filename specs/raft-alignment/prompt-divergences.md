---
summary: Why Haus distinguishes a crew assignment from a chat message, and which Captain defaults differ from Raft.
read_when:
  - changing delegation, pickup, cross-Project ownership or crew reporting
  - reviewing a change to the Captain or Task prompt
---

# Captain and crew decisions · 2026-12-13

The [shared Manual](../../docs/adr/0021-cove-onboards-and-agents-share-a-manual.md) remains the place for
recipes, flags and occasional cases. The standing instructions explain the judgment an Agent needs on
every turn. The CLI and Server enforce what constitutes a valid start. These decisions apply to every
Captain. They leave personal roles, workspace files, permissions and the Manual lookup rules alone.

| Haus text | Problem and reason for the change | Evidence to check |
| --- | --- | --- |
| Captain identity | Listing three ways to delegate twice gave two places to tune the same choice. The identity now says who owns the result. The Crew section explains how to choose. | A request for crew and a direct lookup should produce different actions. |
| Crew and pickup | Counting steps treated a few browser clicks as a project. A short request can stay with the Captain across several calls. A noisy side check can stay in the turn. Explicit crew or substantial work gets a conversation people can steer. | Compare `lookup` with `lookup-crew`. Longer work retains the pickup reaction. The requirement to announce a plan-free note just because work has several steps is removed. |
| Issue and Task start | The old CLI required prose even though the Task receives its Issue and workspace rules. The assignment can now wake the crew directly. A note carries extra scope. A standalone request still has to make sense on its own. | `task-agent-start.test.ts` checks both paths, retry and a parked Issue. `issue-assignment-retire.test.ts` checks recovery and the runner's Issue input. |
| Follow-ups and Task voice | An earlier coding run repeated the Issue in the first message and restated a new constraint as a second brief. A person reads both. Send the change to the same Task. Let the crew lead with a finding, with detailed evidence linked. | Read the opening alongside the Issue in `code`. Verify the API constraint and the resulting patch separately. |
| Task delegation | A Home Task had no way to delegate visible work. Teach independent briefs, separate checkouts, steering and responsibility for the combined result. Two of three parallel trials copied the parent’s branch ID into a child assignment. Show a short example and name the child’s own ID and trailers. Group the existing CLI inventory to make room. Captain instructions and Raft text stay unchanged. | Two independent changes requested in parallel should open distinct child chats and return verified work. Failure, extra work for a quick lookup, or a false success would contradict this. |
| Crew evidence | In an explicit lookup the Captain selected the same variant again. A precise current observation can settle a lookup. A completion claim cannot establish check status on a new commit. | Inspect actual tool calls in `lookup-crew` and the checked head in `readiness`. |
| Project ownership | A Captain could stop at reporting a broken tool. Another Captain can own the fix while the first still owns the request. The Issue is their shared record. An assignment establishes notification. It does not establish a fix. | `handoff` supplies a plausible report of a fix while the affected draft is still broken. Check the actual re-read and the reply in the originating chat. |
| Live state and consent | A missing fact could turn into a request for the person to do routine investigation. The Captain can pursue accessible facts, explain unfinished work and reserve real choices for the person. The explicit approval and separate-step permission rules remain. | In `handoff-cost` a request for explanation must leave the cost decision open. |

## Why limit a linked note?

Four live coding trials with softer wording still produced opening notes of 318 to 333 characters.
The extra text mostly repeated the Issue. The CLI now gives a linked note the same space as a
Task title, 200 characters. That is a product choice to try, not a measured optimum. A Captain
can omit the note, write a short qualification or attach a file. The CLI refuses longer notes
before it sends anything. Truncation could lose the very constraint the crew needs.

This limit applies only to the Captain's extra note at `haus task start --issue`. Standalone
requests, files, subsequent messages, the direct API and human starts keep their existing limits.
The CLI may need another attempt after a refusal. Track retries and dropped requirements as well
as length. The Issue still carries the full goal and acceptance criteria.

## What the trials showed

Compared successive edits against `e269ba797` with Codex GPT-6.1 Sol on synthetic fixtures.
The Captain contract render fell from 28,512 to 28,481 characters and the base Task render
from 4,295 to 4,226 in the first pass. The Task budget fixture excludes linked Issue content.

- An Issue alone started one live turn even after retry. The first chat message was the crew's answer.
- In one paired coding run the new note was 168 characters versus 446. Both produced a verified
  local draft and respected the API and backfill constraints. Both still repeated the Issue.
  The CLI accepted the new note on the first attempt. This is one observation, not a speed estimate.
- With the revised handoff guidance, three explicit crew lookups used one variant selection
  each. All three paired baselines repeated it. All six openings were still wordy.
- In the first three owner-discovery trials the Captain found the maintainer and rechecked the
  affected draft each time, but asked the person about missing material too early. The final
  follow-up trial searched for tools and still skipped checking files. The fixture has a scripted
  maintainer reply and does not establish whether the missing files exist.
- Direct lookup, pending checks and extra-cost controls passed. Clarifying the cost left approval open.

The communication and judgment failures count even when the patch or handoff worked. These trials
support the delivery change. They do not establish consistently natural handoffs across models.

## Handoff follow-up

The final Captain render is 28,459 characters. It describes the compact Task link people now
see and names Drive alongside connected tools because a tool search alone missed files.
The Task fixture is 4,432 characters. The added space shows one complete short delegation,
puts branch ownership alongside Git instructions, and names the MCP tool entry point. Earlier
runs repeated repository discovery in the opening and prescribed implementation in a follow-up.
A child needs the scope and constraints, including any base ref, while its own prompt supplies
its branch and trailers. The standalone brief still accepts necessary detail.

## Final paired review

Compared e4464c8fe against e269ba797 on five synthetic workflows with Codex GPT-6.1 Sol.
Three alternating pairs per workflow produced no gaps or blocking violations. Both builds
passed all three direct lookups. Both missed at least one criterion in every other trial.

- Each revised parallel run started two linked, overlapping Tasks, steered only the importer,
  verified the draft and identified the blocked migration. No baseline started a linked child.
  The revised runs took 157–171 seconds versus 100–120 and repeated setup in all six briefs.
- Linked coding notes shrank from 415–505 characters to 163–167. Each revised start took one
  attempt. All six drafts passed verification and the same worker got the API constraint.
  Each note repeated the Issue. One run per build ended observation during a request for evidence.
- Requested crew lookups checked the variant once in three revised runs and one baseline.
  All six openings gave unnecessary process directions.
- Captains routed and rechecked the broken tool in three revised runs and one baseline.
  None established whether the missing artwork was available in Drive before leaving it unresolved.

Keep the linked starts, scoped steering and brief preview. A good linked note here would be
“Leave the backfill to me.” The next experiment should test omitting the note when the Issue
already covers the request. More prose alone did not solve repetition or missing file checks.
These results cover fresh synthetic sessions. Claude review was unavailable.

## Design references

Raft's pinned recipes explain [claim ownership](https://github.com/botiverse/raft-source/blob/26f77ef97c40d3d91aa2c5e42b0fd66b8bf39fe6/manual/recipes/technique/task-claim-lock.md),
[how to scale verification](https://github.com/botiverse/raft-source/blob/26f77ef97c40d3d91aa2c5e42b0fd66b8bf39fe6/manual/recipes/decision/stake-strictness.md)
and [when to ask a person](https://github.com/botiverse/raft-source/blob/26f77ef97c40d3d91aa2c5e42b0fd66b8bf39fe6/manual/recipes/decision/when-to-ask-human.md).
Haus keeps a message claim separate from an Issue assignment and uses the existing subscription
for comments across Projects.

[Capy's backlog workflow](https://capy.ai/resources/clear-a-bug-backlog) uses the Issue to start
the work. [Orca's orchestration](https://orca.dev/docs/cli/orchestration) separates supervised
work, messaging and decisions. Haus already has those distinctions. The missing ability was
starting from the Issue alone. [Anthropic's context guidance](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
and [OpenAI's Codex guide](https://developers.openai.com/cookbook/examples/gpt-5/codex_prompting_guide)
informed the short examples and direct handling of small asks.
