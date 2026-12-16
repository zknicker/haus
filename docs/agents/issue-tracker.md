---
summary: Track outcomes in Haus Issues and work on them in Task conversations.
read_when:
  - using issue-writing, PRD, or triage skills in this repo
  - changing where Haus agent-skill issues are tracked
---

# Issue tracker

An Issue tracks an outcome. A Task is the conversation where an Agent works toward it.
Use `haus issue list --all` to check for existing work and `haus issue show GEN-12`
to read it. Publish a new outcome with `haus issue create --title "…"` in its Project.
Triage labels, priorities and status belong to the Issue.

A backlog Issue can wait without a Task. To delegate a ready Issue, use
`haus task start --issue GEN-12 --target "#channel" --from <messageId>`.
That starts a conversation and moves the Issue to In progress. Link additional Tasks with
`haus issue link GEN-12 --task k3mq7xta`. A standalone lookup needs no Issue.

Verify the outcome before `haus issue update GEN-12 --state done`. A merge alone may
leave deployment or review outstanding. Read a Task with `haus message read --target task:k3mq7xta`.
See [Issues](../features/issues.md) and [Tasks](../features/tasks.md).
