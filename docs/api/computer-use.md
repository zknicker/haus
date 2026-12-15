---
summary: The Device Access and computer use tRPC surface (`computer.setAgentAccessScope`, `computer.setComputerUse`, `computer.stewards`, `computer.desktopActivity`, `computer.onDesktopActivity`, `computer.stopDesktopInput`, and the `computer.list` fields), the Agent's `GET /api/agent/computers`, its refusal codes, and how the Server answers a refused invocation.
read_when:
  - calling or changing a Device's Access (Private or Shared) or computer use procedure, or the `computerUse*` and `*AgentAccess*` fields of `computer.list`
  - changing `GET /api/agent/computers` (`haus computer list`)
  - changing the Server's invocation gate, `not-found`, `no-access`, `task-machine-only`, or the `refusal` ledger column
---

# Computer use API

The App's tRPC surface for computer use. [specs/computer-use.md](../../specs/computer-use.md) is
the normative contract; this page lists the procedures. Inputs and results are the schemas in
`packages/haus-api/src/computer-use.ts` and `computer-agent-access.ts`. Server code lives in
`apps/server/src/haus-api/computer/`, `apps/server/src/computers/set-computer-use.ts`,
`set-agent-access-scope.ts`, `apps/server/src/computer-access/`, and
`apps/server/src/computer-use/`. Every procedure runs for an active member of `serverId`.

| Procedure | Input | Result | Who |
| --- | --- | --- | --- |
| `computer.setAgentAccessScope` | `{ serverId, computerId, scope: 'private' \| 'shared' }` | `{ computerId }` | Attacher for `shared`, steward for `private` |
| `computer.setComputerUse` | `{ serverId, computerId, enabled }` | `{ computerId }` | Attacher to turn on, steward to turn off |
| `computer.stewards` | `{ serverId, computerId }` | `{ attacher: { displayName, handle }, name }` | Any member |
| `computer.desktopActivity` | `{ serverId, computerId }` | `{ commands: [{ agentId, invocationId, since }] }` | Any member |
| `computer.onDesktopActivity` | `{ serverId }` | stream of `{ serverId, computerId }` | Any member |
| `computer.stopDesktopInput` | `{ serverId, computerId }` | `{ stopped }` | Any member |
| `computer.list` | `{ serverId }` | each Computer also carries `agentAccessScope`, `canShareAgentAccess`, `canChangeAgentAccess`, `computerUseEnabled`, `computerUseChangedAt`, `canChangeComputerUse`, `canEnableComputerUse` | |

- A steward is the Device's attacher, an Owner, or an Admin; anyone else is refused `FORBIDDEN`.
  Only the attacher widens a setting (`shared`, computer use on), Owners and Admins included.
  The settings publish `computer.updated`.
- Access is `private` (the default) or `shared`. Private allows only agents whose Machine is the
  Device: live Captains whose `agents.computer_id` it is and active Tasks whose `tasks.computer_id`
  it is. Shared allows every live Captain and active Task on the Server too.
- Setting `private` fences every agent it bars: its running commands are cancelled, and an
  unaccepted one settles `no-access`.
- Computer use is one switch: on, every agent that Access allows may use `desktop`.
- `computer.stewards`, `computer.desktopActivity`, and `computer.stopDesktopInput` answer
  `NOT_FOUND` for a Device that is gone.

A macOS Computer's reported inventory carries `computerUse`: `installed`, `version`,
`accessibility` and `screenRecording` (`granted`, `denied`, or `unknown`), `macosVersion`,
`appPath`, and `permissionsMoved: true` while an update has moved the permissions to `Haus
Computer.app` and they are not granted again. Readers ignore keys they predate.

## Agent computer list

`GET /api/agent/computers` (`haus computer list`) answers an Agent's run credential with every
Computer on its Server: `{ computers: [{ computerId, name, online, operatingSystem, machine,
allowed, computerUse }] }`. `machine` marks the Agent's Machine, `allowed` is whether Access
allows the Agent there, and `computerUse` is whether a `desktop` call from this Agent would pass
the switch. The CLI prints one line each, such as
`MacBook (cmp_123) · online · macOS · allowed · computer use`.

## Refusals

Every invocation kind is refused `not-found` when its `computer` matches no Computer on the
Server, or a name several share (the text lists their ids), and `no-access` when the Device is
Private and is not the agent's Machine (or when a Task is archived). Those run before the router
records the row and again on every resend.
`no-access` says the Device is Private, names the attacher by @handle, and links the Device page's
Access section (`#access`). A text result from a Computer other than the Agent's Machine starts
with `[Ran on <name>]`.

The invocation router answers a refused `desktop` invocation itself, records the ledger row
`finished` with `agent_invocations.refusal` set to the cause (`off`, `not-mac`, `offline`,
`not-ready`), and sends nothing to the Computer. `not-listed` and `task-machine-only` appear only on
historical rows. A Computer's screen preflight reports
`locked`, `no-session`, or `switched-out` in the `refusal` field of `invoke-result`; the Server
records it the same way. The outcome is `failed`, or `offline` for an offline Device, and the text
is the spec's [refusal shape](../../specs/computer-use.md#refusals). A `desktop` call while another
session holds that Computer's desktop lease is refused `desktop-busy` the same way, naming the
holder ([Tasks](../../specs/tasks.md#long-work-and-the-desktop)). Only `desktop` invocations get
those causes; other kinds are refused only `not-found`, `no-access`, or `offline`.

The optional `computerUse.passwordDelaySeconds` reports the password delay after sleep or screen saver activation. Zero means immediate. An absent value means disabled, unknown, or unreported.

## Permission setup

A Device steward can call `computer.watchPermission` with `serverId`, `computerId` and
`permission` (accessibility or screenRecording). The Server sends a `watch-permission` frame
only while computer use is enabled. The result `sent` is false for disabled or offline Devices.
A sent request carries no permission verdict. Changes arrive through the normal Computer report
and `computer.onUpdated`.
