---
summary: Agent-skill issue tracker for Haus. Issues live in Haus Issues and are filed, read, and updated with `haus issue`; a Task does the work on one.
read_when:
  - using issue-writing, PRD, or triage skills in this repo
  - changing where Haus agent-skill issues are tracked
---

# Issue tracker: Haus Issues

Issues and PRDs for this repo live in Haus Issues, not GitHub Issues or local Markdown. The
contract is [specs/issues.md](../../specs/issues.md). `haus issue --help` lists the commands and
flags.

- When a skill says "publish to the issue tracker", file it in the Project the work belongs to:
  `haus issue create --title <text> < body.md`. If the Project is unclear, ask.
- When a skill says "fetch the relevant ticket", read it with `haus issue show <code>`, for
  example `haus issue show GEN-12`.
- Several findings become one Issue each.
- Work on an Issue happens in a Task. Start one with `haus task start --issue <code> < brief.md`,
  or link an existing Task with `haus issue link <code> --task <id>`
  ([ADR 0062](../adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md)).
