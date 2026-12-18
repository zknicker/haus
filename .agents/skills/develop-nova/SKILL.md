---
name: develop-nova
description: Implement or debug Haus Nova features, navigation, window behavior, client state, drafts, events and Server integration in apps/nova. Shared controls and Gallery stories belong to develop-haus-kit. Skip for architecture questions, reviews and Electron-only changes.
---

# Develop Nova

Read [Strata](../../../docs/internals/strata.md) and the [current sprint](../../../apps/nova/PLAN.md).
Find the user outcome in the [journey inventory](../../../apps/nova/parity/inventory.json).
Identify the authoritative writer and one observable failure before editing.

Trace the action from the Odin feature through the Mac host to the Swift client.
Keep the change in the owner identified by Strata. For example, tab navigation and the
draft visible in a chat can have different lifetimes. Check what survives switching tabs.
Use the existing Haus API for durable changes. For a shared control, use
[develop-haus-kit](../develop-haus-kit/SKILL.md) for that portion.

Use [verify-haus-parity](../verify-haus-parity/SKILL.md) for the affected journey.
Give a fresh reviewer [review-strata](../review-strata/SKILL.md) before publishing.
