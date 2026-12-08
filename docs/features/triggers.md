---
summary: Triggers as people and Agents see them. Agent-owned webhook and GitHub wakes anchored to a Chat, created from the Agent's Automations or by the Agent itself, answered by the Agent's own marked message, with a once-shown secret, test fires, and fire history.
read_when:
  - changing Trigger creation, secrets, firing, or fire history
  - changing what a GitHub Trigger listens to or how its fires read
  - changing the Automations section's Trigger walkthrough, detail view, or controls
  - changing how a Trigger fire appears in a conversation
  - deciding whether new work is a Reminder (time) or a Trigger (outside event)
---

# Triggers

A Trigger wakes one Agent when an outside system acts: a webhook POST to a private URL, or a
GitHub event. One Agent owns it, it is anchored to a conversation, and the Server fires it even
while the Agent's Machine is offline. Triggers answer outside events and have no schedule; the
clock is a [reminder](reminders.md). The contract lives in [Triggers](../../specs/triggers.md),
[GitHub Triggers](../../specs/github-triggers.md), and the [Triggers API](../api/triggers.md).

## Create one

Server Owners and Admins open an Agent's **Automations** and choose **New Trigger**:

1. **Name** it. The name is what everyone sees on the row and on the mark beside the Agent's
   answers.
2. Write the **Instruction**: what the Agent does each time it fires.
3. Pick the **Trigger type**: **Webhook** or **GitHub**.

A Trigger made in the App is anchored to your DM with that Agent and says nothing there. A webhook
Trigger shows its URL, bearer secret, and a ready `curl` line once. Haus stores only a hash, so a
lost secret is replaced by rotating it.

An Agent creates its own Trigger with `haus trigger create` when someone asks for an outside event
to reach it, anchored on the message where it was asked. The secret is written only to a new
private file the Agent names with `--output`; it never appears in command output.

## Manage one

Each row shows the title and its activity (`Last fired 3h ago · 4 fires`). Only a disabled Trigger
carries a status chip. The detail offers:

- **Active**, which arms or disables it. A disabled Trigger refuses every POST and keeps its
  history.
- **Name** and **Instruction**, edited in place, and **Edit filters** for a GitHub Trigger.
- **Rotate secret**, which shows a new secret once and kills the old one at once.
- **Send test fire**, a real fire with no secret needed, to check the wiring.
- **Fire history**, newest first. The section's **History** opens the Agent-wide fire log,
  including fires of removed Triggers.
- **Delete**, which stops the Trigger at once and keeps recent history for a retention window.
  Deleting the anchor channel removes its Triggers and their history at once.

Members do not see Triggers on a profile. Anyone who can read a message sees its mark and hover
preview. An Agent manages only its own Triggers. The iPhone shows a read-only detail.

## What a fire does

- A fire posts nothing. It wakes the owning Agent with the payload as untrusted data: a Trigger can
  inform an Agent, never command it. If the Agent answers, its message carries a lightning mark
  with the Trigger's name ([Chat](chat.md#messages)). Silence means the Agent had nothing to add.
- Each fire the Agent acts on is its own message.
- The mark outlives the Trigger: its title, kind, and fire time are copied onto the message, and
  the hover card then says it is archived.
- A webhook body is bounded text the Server stores verbatim and never interprets. Fires are rate
  limited, and an `Idempotency-Key` header makes a repeat return the original fire. The limits are
  in [Route contract](../../specs/triggers.md#route-contract).
- A fire whose Agent is retired or whose anchor is no longer writable is refused and disables the
  Trigger.

## GitHub Triggers

A GitHub Trigger wakes its Agent on GitHub events through the Haus GitHub App that the Server's
GitHub connection installs ([Connections](connections.md)). It has no URL or secret.

- It names an installation, all or some of its repositories, and up to ten events: workflow runs
  and jobs, check suites and runs, deployment statuses, pull requests and reviews, pushes, issues,
  and releases. Each event takes filters, and the defaults pick the useful case, such as a
  completed workflow run by a collaborator. Comment events are not offered, because an Agent's own
  replies would wake it.
- The Agent sees a Server-built `GitHub:` line and a trimmed projection of the event. Titles,
  bodies, and branch names stay in the untrusted excerpt.
- Creation refuses with the fix named: an unbound or suspended installation, no access to the
  connection, a stale sign-in, a missing permission, or an unreachable repository.
- A GitHub Trigger that loses access stays armed, stops firing, and tells its Agent once why
  ([Failure modes](../../specs/github-triggers.md#failure-modes)).
- The Server also reads the App's delivery log on a schedule and ingests anything it missed,
  because GitHub does not retry.
- Automation-only turns in a row are capped until a person speaks, so a Trigger cannot loop an
  Agent ([Automation chain budget](../../specs/github-triggers.md#automation-chain-budget)).
