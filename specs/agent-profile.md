---
summary: Agent profile. What each Captain settings editor holds (Runs on, Model, Automations, Skills, Permissions, Workspace, Activity) and the Captain profile modal. Editors open as drill-ins in the Captain panel (specs/agent-panel.md); there is no standalone profile page.
read_when:
  - changing a Captain settings editor or the Captain profile modal
  - changing per-Agent settings surfaces, their Server APIs, or Computer-backed workspace access
---

# Agent profile

A Captain's settings are editors that open inside the Captain panel under a back arrow
(`apps/website/src/features/agent-panel/agent-panel-model.ts`). The panel itself lives in
[Agent panel](agent-panel.md). Overview's Setup rows open Runs on and Model; All settings lists the
rest. The header's `···` holds Profile and, for Owners and Admins, the lifecycle verbs.

## Editors

- **Runs on** (`runs-on`). The Captain's Machine, with a change flow (`agent.setMachine`).
- **Model** (`model`). Desired runtime, model, and effort beside the effective state
  ([desired and effective config](agent-desired-effective-config.md)).
- **Automations** (`automations`). Reminders and Triggers. Reminder creation is conversational.
- **Skills** (`skills`). The Agent's skills by display name, with host imports and operator edits
  ([skills](skills.md)).
- **Permissions** (`permissions`). One switch per power the Agent holds over other Agents, such as
  **Manage connections**. Only Owners and Admins see it; a Member's link lands on Overview.
- **Workspace** (`workspace`). A read-only file tree and viewer over the Agent's real workspace
  through the authorized Server and Computer relay. The Server replicates no workspace files.
  Hidden files show only while the toggle is on; sensitive files and skipped heavy directories
  never show.
- **Activity** (`activity`). Semantic lifecycle and tool-category history from Server records
  ([Agent activity](agent-activity.md)), with Copy Diagnostic Info. Raw tool evidence is not part
  of it.

Connections are not a Captain editor: they belong to the home Project
([MCP](mcp.md#agent-access)).

## Profile modal

The Captain profile modal is the one profile editor: name, handle, description, the private
conversation style (at most 2,000 characters), the signature emoji, color, home Project, Machine,
Model, and who created the Agent and when.

- Only Owners, Admins, and the Agent itself read or write the style and emoji
  (`agent.conversationStyle`). Other Agents never see them.
- The Agent edits its own style only when an Owner or Admin asks. The style governs voice only,
  never rules, permissions, or how the Agent works.

## Rules

- The App talks only to the Server through tRPC and never invokes a Computer directly.
- Reads never start, resume, rotate, or otherwise change Agent execution.
- Clicking an Agent's name in a transcript header inserts an @mention; its avatar opens the
  Captain.
