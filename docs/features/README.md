---
summary: Feature docs index for Haus product capabilities.
read_when:
  - looking for Haus's user-facing product capabilities
  - adding, renaming, or reorganizing feature docs
---

# Features

Feature docs describe what Haus exposes as a product. Architecture,
implementation ownership, and runtime details live under
[internals](../internals/).

| Feature | Doc |
| --- | --- |
| Chat | [Chat](chat.md) |
| Notifications | [Notifications](notifications.md) |
| Agents | [Agents](agents.md) |
| Agent conversation behavior | [Agent conversation behavior](agent-conversation-behavior.md) |
| Context management | [Context management](context-management.md) |
| Rich references | [Rich references](rich-references.md) |
| Claims | [Claims](claims.md) |
| Decisions | [Decisions](decisions.md) |
| Pull requests | [Pull requests](pull-requests.md) |
| Task workspace | [Task workspace](task-workspace.md) |
| Activity | [Activity](activity.md) |
| Reminders | [Reminders](reminders.md) |
| Triggers | [Triggers](triggers.md) |
| Skills and Tools | [Skills and Tools](skills.md) |
| Connections | [Connections](connections.md) |
| Computer use | [Computer use](computer-use.md) |
| Usage | [Usage](usage.md) |
| Pets and rewards | [Pets and rewards](pets.md) |
| Appearance | [Appearance](appearance.md) |

Memory, Wiki, cron automations, and the first task tracker were retired; see
[ADR 0014](../adr/0014-cli-is-the-agents-only-output-channel.md). Agents
speak only by sending messages (see [Agent Inbox](../../specs/inbox.md)).
Chat-first [Claims](claims.md) and [Reminders](reminders.md) are their
successors.
