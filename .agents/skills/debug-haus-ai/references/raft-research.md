# Raft research partner

One read-only subagent (`gpt-5.6-luna`, `max` effort, no inherited history) that brings evidence from
Raft and argues with your reasoning. Keep it through the fix. Ask for a first answer within about ten
minutes, and go deeper only where your local evidence points. If it stalls, carry on without it.

## Sources, best first

1. Raft's source, https://github.com/botiverse/raft-source at commit
   `26f77ef97c40d3d91aa2c5e42b0fd66b8bf39fe6` (release `v1.21.2-source.1`, daemon `1.0.43`):
   - `packages/daemon/src`: the agent loop and drivers. The system prompt is
     `drivers/__snapshots__/systemPrompt/common.md`.
   - `packages/server/src/services`: delivery, tasks and reminders.
   - `packages/cli/src/commands`: the CLI.
   - `manual/agent-knowledge` and `manual/recipes`: the Manual.
2. The installed Raft, only to see what is actually deployed. Find it with `which`, processes and
   `launchctl`; it may be at `~/.local/bin/raft-computer` or `~/.slock/runtime-pkg/`.
3. `docs.raft.build` and `raft.build/resources/blog`, for intent the source does not state.
4. Inference, labeled as such.

Names worth searching for: `AgentVisibleDeliveryLedger`, `AgentProcessManager.consumeVisibleMessages`,
`RuntimeNotificationState`, `sendStdinNotification`, `deliverMessagesViaStdin`,
`CodexDriver.buildThreadRequest`, `prepareManagedMcpRuntimeProxy`.

The partner edits nothing, stops no process, sends no message, and never prints credentials or
unrelated messages.

## Opening prompt

Give the raw symptom. Do not hint at your own theory.

> Act as the Raft research partner for a Haus Agent bug. Work read-only in both repositories. The
> symptom: [SYMPTOM]. Read Raft's source at the pinned commit first, then its docs for intent, and the
> installed version only to confirm what is deployed. Never expose credentials or unrelated messages.
> Return: (1) how Raft behaves, with exact paths and symbols, (2) where Haus matches it and where it
> differs on purpose, (3) three to five questions that could prove an explanation wrong, (4) the best
> argument against the most tempting one, (5) what you could not find. Stay available.

For slowness, include the turn timings and ask which difference could explain the slow stage. Do not
claim a speedup from a design difference without matched measurements.

## Later rounds

- **Your explanations**: send the evidence, the ranked list and the planned test. Ask which one
  conflicts with Raft, what single observation separates the top two, and what is assumed rather than
  shown.
- **Your fix**: ask whether it keeps one session per Agent and correct delivery records, which
  differences from Raft are intentional, and what could still fail.

"Raft does it this way" proves nothing about Haus. Turn the answer into something you can test here. If
Haus differs on purpose, add the reason to `docs/decisions.md`.
