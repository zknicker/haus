---
name: project-goals
description: "Use when planning Haus work or judging readiness. Define success and blockers for the person waiting, the team reading chat later and the operator recovering a run."
---

# What counts as done in Haus

A person can ask once, leave and come back to the right answer or a failure they can act on.
Another reader can tell what happened from the same history. The operator can tell what is safe
to resume.

## Set a baseline

Name the person, the chat, the change they should notice and one outcome that would rule it out.
Replay the same local fixture on the unchanged revision and the candidate with the same membership,
session state, Computer availability and model settings. Record the revisions, counts and any
missing observations. A broken baseline can reproduce a bug. It doesn't set the bar for success.

## Follow the result across the affected parts

- **Chat and App.** Compare message ids, authors and links after reopening. While the person is
  away, a [Captain exchange](../../../apps/server/test/captain-message.test.ts) adds no human
  unread. The answer to the person counts once. A faster view that drops a message on reconnect fails.
- **Server.** Count writes and wakes for both the intended recipient and a bystander. A
  [refused Claim](../../../apps/server/test/haus-claim-membership.test.ts) leaves no new work.
  After a lost Home response, [retrying the same request id](../../../apps/server/src/tasks/task-start-record.ts)
  by the same person on that Server returns the original Task if it committed. Home sends a new
  request id when the person changes Project. Two accepted requests for different Projects must
  yield distinct Tasks.
  For a [mention routing change](../../../docs/decisions.md#agents-and-sessions), even one wrongly
  excluded addressee in the mention scope eval blocks it.
- **Runner and Computer.** Compare delivered input, invocations and visible output. Repeating a
  command whose outcome is unknown blocks shipping even if the reply looks right. A
  [failed starting checkout](../../../apps/server/test/task-checkout-retry.test.ts) pauses the
  Task with a reason before work begins. In that case [dispatch counts as no output](../../../apps/runner/src/turn/turn-summary.test.ts),
  so Retry keeps the same Task, request, repo and ref. Starting without the repo takes a person's
  choice. After a [failed fetch](../../../apps/computer/src/repos/agent-worktrees.test.ts), a usable
  existing worktree opens with a warning. Once a checkout opens, even a brand new one, a
  [failed setup](../../../apps/computer/src/checkout-setup/setups.test.ts) warns about missing
  dependencies and the Task continues.

Report the benefit against baseline alongside the worst regression. Missing evidence leaves the
claim open. Label any new speed target as proposed and report the measured time separately. Use the
[App benchmarks](../perf-haus-app/SKILL.md) and [checks for the change](../../../docs/operations/testing.md#change-routing)
for the actual budgets and proof.
