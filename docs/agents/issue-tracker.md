---
summary: Where work is tracked. Outcomes are Haus Issues, and Tasks are the conversations that do them.
read_when:
  - using an issue-writing, PRD or triage skill in this repo
  - starting, linking or closing tracked work
---

# Issue tracker

When a skill says "issue tracker", it means Haus Issues (`haus issue`). `haus task` starts an Agent
conversation instead.

- Look first: `haus issue list --all`, `haus issue show GEN-12`.
- File an outcome: `haus issue create --title "…"` in its Project. It can wait without a Task.
- Hand it to an Agent: `haus task start --issue GEN-12 --target "#channel" --from <messageId>`. The
  Issue moves to In progress. Link more Tasks with `haus issue link GEN-12 --task k3mq7xta`.
- Read a Task: `haus message read --target task:k3mq7xta`. A one-off lookup needs no Issue.
- Close it after checking the outcome: `haus issue update GEN-12 --state done`. A merge can still
  leave a deploy or review open.

Triage labels go on Issues, never Tasks: `needs-triage`, `needs-info`, `ready-for-agent`,
`ready-for-human`, `wontfix`.

Skills that ask for domain docs or ADRs should read [CONTEXT.md](../../CONTEXT.md) for terms and
[decisions](../decisions.md) for reasons. There is no ADR folder. Add to `decisions.md` only when the
choice is live in the code and someone would undo it without the reason.
