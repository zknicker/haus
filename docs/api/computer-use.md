---
summary: The Device Access and computer use API. Who may change Shared and Computer use, what Private fences, the Agent's `GET /api/agent/computers`, and how the Server refuses an invocation (`not-found`, `no-access`, and the desktop causes).
read_when:
  - calling or changing `computer.setAgentAccessScope`, `computer.setComputerUse`, `computer.stewards`, `computer.desktopActivity`, `computer.onDesktopActivity`, or `computer.stopDesktopInput`
  - changing `GET /api/agent/computers` (`haus computer list`)
  - changing the Server's invocation gate, its refusal causes, or the `refusal` ledger column
---

# Computer use API

[Computer use](../../specs/computer-use.md) is the contract and
[Computer use](../features/computer-use.md) the product view. Shapes live in
`packages/haus-api/src/computer-use.ts` and `computer-agent-access.ts`; procedures in
`apps/server/src/haus-api/computer/`; the gate in `apps/server/src/computer-access/` and
`apps/server/src/computer-use/`. Every procedure needs an active member of the Server.

## Who may change what

- A **steward** is the Device's attacher, an Owner, or an Admin. Anyone else is refused
  `FORBIDDEN`.
- Only the attacher widens a setting: Shared on, or computer use on. Any steward narrows one.
  Changes publish `computer.updated`.
- **Private** (the default) allows only agents whose Machine is the Device: live Captains whose
  `agents.computer_id` it is and active Tasks whose `tasks.computer_id` it is. **Shared** also
  allows every live Captain and active Task on the Server.
- Setting Private fences every agent it now bars: its running commands are cancelled, and an
  unaccepted one settles `no-access`.
- Computer use is one switch. On, every agent Access allows may make `desktop` calls.
- Any member may read `computer.stewards` and `computer.desktopActivity` and call
  `computer.stopDesktopInput`. All three answer `NOT_FOUND` for a Device that is gone.

## The Agent's view

`GET /api/agent/computers` (`haus computer list`) lists every Computer on the Agent's Server with
whether it is online, whether it is the Agent's Machine, whether Access allows the Agent, and
whether a `desktop` call would pass the switch.

## Refusals

The gate runs before the router records an invocation and again on every resend.

- `not-found`: the `computer` matches no Computer on the Server, or a name several share. The text
  lists their ids.
- `no-access`: the Device is Private and is not the agent's Machine, or the Task is archived. The
  text names the attacher by @handle and links the Device page's `#access`.
- A `desktop` call can also be refused for `off`, `not-mac`, `offline`, or `not-ready`. The router
  answers these itself, records the ledger row `finished` with `agent_invocations.refusal` set, and
  sends nothing to the Computer. A Computer's screen check can answer `locked`, `no-session`, or
  `switched-out`, recorded the same way. Another session holding the desktop lease gets
  `desktop-busy` with the holder named ([Tasks](../../specs/tasks.md#long-work-and-the-desktop)).
- A text result from a Computer other than the Agent's Machine starts with `[Ran on <name>]`.

The refusal text follows the spec's [refusal shape](../../specs/computer-use.md#refusals).
