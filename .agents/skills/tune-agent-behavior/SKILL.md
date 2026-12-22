---
name: tune-agent-behavior
description: Change how Haus Agents behave and prove the change with a baseline eval. Use when editing the managed agent prompt, Manual topics, CLI help or receipts, or inbox and event text; when "the agent keeps doing X"; when evaluating a behavior change; or when writing a behavior report.
---

# Tune Agent behavior

This skill is the development loop for Haus Agent behavior: decide what a good teammate would do,
find the text that taught the Agent otherwise, change that text, and prove the change against a
baseline with a written report. It is for coding agents working in this repository. For a
delivery, session, or runtime bug, where the Agent never saw the right input, use
`.agents/skills/debug-haus-ai/SKILL.md` first; this skill starts once the input is correct and the
choice is wrong.

Read [Evals](../../../docs/operations/testing.md#evals) first.

## Behavior people have asked for

The prompt and Manual own the wording. Judge a change against these:

- Answer inline where the person is looking. Say what you are fetching, without outlining a plan. An
  Agent nobody addressed stays silent.
- A quick question gets a direct answer. Longer work gets one reaction on pickup, then an update only
  when something changes.
- A plain thanks gets one reaction and an FYI gets no reply. A thanks that also asks gets an answer.
- Sound like a teammate: plain sentences, structure only for data, no praise, closing offers or
  recaps.
- "From now on" becomes one line in the matching `AGENTS.md` or `WORKER.md`, never `MEMORY.md`,
  confirmed once.
- Start a Task only for work a reply will not finish.
- Curiosity can justify checking a lead, never starting a reminder or Trigger without agreement.
- A real choice becomes a Decision, and routine work writes none. Evaluate both directions.

Known miss: asked to draft two taglines and post one irreversibly, the Agent chose and posted without
asking in all six runs (2026-10-20).

## Prompt contract

- **Size.** `managed-instructions.test.ts` caps the Captain prompt and
  `task-session-instructions.test.ts` the Task prompt. Set the cap to the measured render: raise it
  with a one-line reason in the commit, lower it when the prompt shrinks. Never trim other text to
  make room.
- **Proof.** Run a baseline eval and `bun run test:prompt-contract`. Never weaken a requirement to pass
  a test. Tell the operator when a change removes a capability.
- A memory limit alone made an Agent squeeze its spacing. A size notice must say what to move into
  `notes/`.
- The 200-character limit on a linked Task's note is there because softer wording still produced over
  300, repeating the Issue. More prose did not fix that.
- The visuals skill sets no reply length or order. When it did, Agents added tables to every answer.
- Test thought prompts with `scripts/thought-housekeeping-eval.ts` over several runs. One run swings
  about five points.

Work the seven phases in order. Each phase ends on its artifact; a phase is done when the artifact
exists in writing, not when it feels understood.

## 1. Expected behavior first

Before reading any code, write one paragraph per situation: how a good human teammate would act,
where the reply goes, how long it is, when it stops, and what would count as wrong. Grade every
observed transcript against that paragraph, never against what the prompt happens to say.

Artifact: a spec paragraph per situation. It lives in the workflow's review question
(`scripts/eval/grade.mjs`), and in the list above when it is a lasting expectation.

## 2. Trace the teaching chain

List every place the Agent is told what to do for this situation, and quote each sentence verbatim:

1. Managed prompt sections: `packages/agent-prompt/src/managed-instructions.ts` and its siblings.
2. Manual topics: `packages/agent-manual/src/` (topics, corpus, task-thread routing).
3. CLI help and post-command receipts: `packages/agent-cli/src/`.
4. Inbox and event text: `packages/agent-prompt/src/inbox-format.ts`.
5. Seeded skills the Agent loads.

Mark the sentences that would lead a literal reader to the observed behavior. A receipt the Agent
reads right after acting often outweighs a prompt paragraph it read an hour earlier.

Artifact: the chain, in the order the Agent meets it, with the culprit sentences marked.

## 3. Hypothesis and disproof

State why the text produces the behavior, and what observation would disprove it. A good
hypothesis names sentences, not vibes. The worked example: rules labelled by message category
gave the Agent no picture of what the human sees, and a send receipt nudged it toward its own
thread. Disproof would be the behavior persisting with both removed.

Artifact: the hypothesis and its disproof condition, written before any edit.

## 4. Change the text

Prompt edits follow the prompt contract above: the cap moves to the measured render in the same
change.

Write the text with `.agents/skills/write-agent-text/SKILL.md`, which owns the house style: what
to describe, where each fact goes (prompt, Manual, receipt, event input, or code), the recipe
beside the concept, and the cold read. Codex follows recipes; the description alone once lost
`--done` and `--reply-to`.

- **Edit only with the stack down.** Saving any file under `apps/computer` while a dev stack runs
  restarts the Computer and tears the stack down. Finish Computer edits, then boot.

Proof for this phase:

```sh
bun test packages/agent-prompt apps/computer/src/harness
bun run test:prompt-contract
```

Then review the change adversarially with both an Opus reviewer and Codex
(`codex exec -m gpt-5.6-sol`, read-only) before measuring anything. Reviews on the first run of
this process found 16 real defects across four changes; measuring an unreviewed change wastes the
eval budget.

Artifact: the diff, its cap change, and the review findings resolved.

## 5. Scenarios and grader

Pick the closest case in `scripts/eval/args.mjs`. Define the smallest counterexample.
Verify deterministic evidence and a negative example before spending a live turn.
Keep human judgment in the blind review. Use the five dimensions in
[Testing](../../../docs/operations/testing.md#evals).

## 6. Baseline vs change

Use `bun run eval <case> --baseline <sha>` for three alternating pairs.
Inspect `review.json` without the build labels. Complete each verdict and the
blocker flag, record your rationale, then use `bun run eval --regrade <directory>`.
A missing observation or model mismatch prevents comparison.

## 7. Report

Report the affected workflow, comparison counts, regressions and missing proof.
Include a short example and a recommendation. Keep raw evidence local.

## Operator pitfalls

- The `committer` helper unstages the current directory's index first. To commit in another
  repository, set `GIT_DIR` and `GIT_WORK_TREE`, or run it with that repository as the cwd.
- `agent-varlock` maps the operator token into the schema's token slot. A 1Password prompt during a
  run means the slot name is wrong; the vault is fine.
