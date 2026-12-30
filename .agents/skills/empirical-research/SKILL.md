---
name: empirical-research
description: "Use to decide whether a Haus idea is worth pursuing, test an assumption or diagnose a regression. Compare the proposed benefit with what people can do today."
---

# What would change our mind?

## Is the idea worth pursuing?

Name who would benefit and which [design principle](../design-principles/SKILL.md) the idea serves.
Pick one [project goal](../project-goals/SKILL.md) and say how you'd measure the benefit. Decide
up front what gain would justify more work and what result or harm would make you drop the idea.

Walk through today's workflow and a sketch of the alternative with the same person, task and
chat history. Include a case where nothing should change. Synthetic cases can expose a flaw.
They can't tell you what people prefer.

## What explains the behavior?

Write down two explanations that predict different observations. Pick the cheapest place to tell
them apart. A missing answer can mean the Agent never saw the request, chose silence, or sent an
answer the App missed. A screenshot fits all three.

Follow a synthetic message id from the Server's chat row through delivery, the Runner's input
and any tool invocation to the reply a second reader sees. Find the first disagreement. Hold the
session and model settings fixed, vary one condition and include a case that should stay unchanged.
A fresh channel still reaches the Captain's existing session.

## Local comparisons

- **Two sends or two requests?** In [Home](../../../apps/website/src/features/capy-shell/use-home-send.test.tsx),
  drop the response and resend the same draft. The retry keeps its request id. Change only the destination
  Project and identical words start a distinct request. The App test shows what it sent.
  Check which [Task the Server returned](../../../apps/server/src/tasks/task-start-person.ts) for each id.
- **Lost input or repeated work?** Compare a [turn cut by an update](../../../apps/server/test/turn-cut-delivery.test.ts)
  before and after it produced output. Count redeliveries separately from continuations on the same
  session. A person's stop should stay stopped. Check [late command results](../../../apps/server/test/agent-invocations-unknown.test.ts)
  by invocation id. Dispatching the unknown command again is a failure even if the transcript looks right.
- **Missing instructions or missing notes?** In the [Gemini stand-in](../../../apps/runner/src/antigravity/antigravity-compaction.test.ts),
  vary which text survives compaction. Inspect the [summary actually sent](../../../apps/runner/src/antigravity/antigravity-summary.test.ts)
  because the log can cut its end. Restore only missing messages. Supply a record of work only
  when notes were cut and work took place. Repeating kept messages can crowd out the notes.
  With both intact expect no additions.
  The fixture proves what Haus supplies. Vendor limits and a live model's next choice remain open.

Report the observation that ruled an explanation out and what remains uncertain. For AI incidents
use [debug-haus-ai](../debug-haus-ai/SKILL.md). Once the input is right, a claim about the Agent's
choice needs a [matched behavior eval](../tune-agent-behavior/SKILL.md).
