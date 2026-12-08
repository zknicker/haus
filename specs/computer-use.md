---
summary: Computer use contract (ADR 0057 decision 11). The top-level `desktop` tool relays agent-desktop commands to a macOS Device. A Device's Access (Private or Shared) gates every invocation kind; its Computer use switch (off by default) gates `desktop`. Covers command classes, the gate and refusal text, the screen preflight, the machine-wide lock, Stop Agent Input, and macOS permissions.
read_when:
  - changing computer use, agent-desktop, the `desktop` built-in, or the `desktop` invocation
  - changing the Device's Computer use switch, its Access, or the invocation gate
  - changing refusal text, the refusal ledger, Stop Agent Input, or `computer.desktopActivity`
  - changing the machine-wide desktop lock, the screen preflight, or the display hold
  - changing which agent-desktop commands look, act, or are refused
  - changing how a Computer reports Accessibility or Screen Recording, or which process holds them
---

# Computer use

A Captain can see and operate the desktop of a macOS Device running Haus Computer once the
Device's attacher turns on Computer use
([ADR 0057](../docs/adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md) decision 11).

## The tool

`desktop` is a top-level runner tool beside `browser` ([MCP](mcp.md#agent-browser)), not part of
the `execute` catalog; `execute` refuses both names. It needs no grant.

- Input is `{ args: string[], computer?: string }`, one
  [agent-desktop](https://github.com/vercel-labs/agent-desktop) command. The Agent learns
  agent-desktop from its bundled skills (`skills get desktop`).
- Each call is one `desktop` invocation ([runtime drivers](runtime-drivers.md#invocations)) with a
  60-second timeout.
- A screenshot is written on the machine and the result names its path. Without a `.png` path it
  lands beside the invocation log and is pruned with it after seven days.
- A non-macOS Computer answers `failed` with "Computer use runs on macOS Devices."

## Command classes

`desktopCommandClass` in `packages/haus-api/src/computer-use.ts` classifies a command by its first
argument as look, act, or refused. Unknown commands are refused. A command is also refused when
any argument is `--session`, `--agent-id`, `--multi-agent`, `--stdin`, or starts with `--trace`;
`--headed` is allowed only on an act command.

## The Device settings

Two settings live on each Device
([ADR 0057](../docs/adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md) decision 4,
[amended 2026-11-29](../docs/adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md#amendment-2026-11-29-access-is-a-device-setting)).
There is no per-Captain list.

| Setting | Default | Meaning |
| --- | --- | --- |
| Access (`computers.agent_access_scope`) | `private` | `private`: only agents whose Machine this is (live Captains by `agents.computer_id`, active Tasks by `tasks.computer_id`). `shared`: every live Captain and active Task on the Server too, through the per-call `computer` target |
| Computer use (`computers.computer_use_enabled`) | off | on: every agent Access allows may run every `desktop` command here. off: every `desktop` call is refused |

Who may change them:

- Only the attacher sets `shared` or turns Computer use on, because other agents then act as that
  person's machine user. Owners and Admins included get `FORBIDDEN`.
- The attacher, an Owner, or an Admin may set `private` or turn Computer use off.
- Setting `private` fences every agent it bars: `agent-fence` cancels their running commands
  there (answers read `no-access`), and unaccepted invocations settle `no-access` without running.
  A reconnecting Computer fences every agent Access no longer allows.
- Every change publishes `computer.updated`. `computer_use_changed_at` is null until the switch is
  first turned on.
- Starting a Task checks its default Machine: a crew Task needs one its Captain may use, a
  person's Task one they attached or a Shared one ([tasks](tasks.md#machine-and-model)).

Looking and acting share one switch, a deliberate departure from Capy: a per-chat ask would make
the Agent wait for a person.

Reads: `computer.list` carries both settings and the `can*` flags; `haus computer list`
(`GET /api/agent/computers`) tells an Agent which Computers are its Machine, allowed, online, and
desktop-enabled; `computer.stewards` tells any member who attached a Device.

## The gate

`apps/server/src/agent-invocations/invocation-gate.ts` resolves the call's `computer` field (id,
then a unique case-insensitive name) and gates every invocation before writing the ledger row, and
again on every resend of an unaccepted invoke. The first cause that applies wins:

| Cause | Applies to | When |
| --- | --- | --- |
| `not-found` | every kind | no such Computer on the Server, or the name is ambiguous (text lists ids) |
| `no-access` | every kind | the Device is Private and not this agent's Machine, or the Task is archived |
| `off` | `desktop` | Computer use is off |
| `not-mac` | `desktop` | the Device is not macOS |
| `offline` | every kind | the Device is not connected |
| `not-ready` | `desktop` | agent-desktop missing, or Accessibility or Screen Recording `denied` |

- A call with no `computer` runs on the Agent's Machine and never falls back.
- A Device the gate cannot read refuses.
- A refused call sends nothing to the Computer. The row is recorded `finished` with its `refusal`;
  a refused resend also sends `invoke-cancel`.
- An `unknown` permission is not a refusal; agent-desktop reports its own failure.
- The Agent never waits inside a tool call for a person.
- A result from a Computer other than the Agent's Machine starts with `[Ran on <name>]`.

## The screen preflight

Inside the machine lock, before agent-desktop runs, the Computer reads `IOConsoleUsers`
(`apps/computer/src/desktop/console-session.ts`) and refuses every command with `no-session`
(nobody logged in), `switched-out` (another macOS user), or `locked`. The Server replaces the
Computer's short text with the full refusal shape.

A sleeping display on an unlocked session is woken (`caffeinate -u`). Act commands run under
`caffeinate -d` for the command only; look commands hold nothing. There is no Keep awake setting
([headless Devices](../docs/operations/computer-use-headless-devices.md)).

## Refusals

Every refusal follows one shape (`apps/server/src/computer-use/desktop-refusal-text.ts`):

1. What was refused and why. Off says since when, or that it was never turned on.
2. Who can change it: the attacher by `@handle`, with a link to the Device page's Access section.
   Readiness, offline, and screen causes ask the attacher to act on the Mac.
3. The ledger: a second refusal in one run says "Already refused this turn. Stop calling
   `desktop`." A refusal this Captain already got for the same cause on this Device says when and
   "Don't ask again; wait for a reply."
4. On a first refusal: ask once in plain text where you're working, link the page, ask for a reply
   when it's changed, then stop.

## One command at a time

Every Agent and every Server attachment shares one screen, so a Computer runs one desktop command
at a time across the machine. Each attachment runs its own daemon, so the lock is a kernel file
lock (`lockf`) owned by the same process group as the command
(`apps/computer/src/desktop/desktop-lock.ts`). Guarantees:

- A daemon that dies, waiting or running, never leaves a command driving the screen; the kernel
  drops the lock with the group.
- Cancel and timeout kill lock and command together.
- Waiting needs no polling.

## Stop Agent Input

- `computer.desktopActivity` lists open `desktop` commands on a Device for any member;
  `computer.onDesktopActivity` notifies on change.
- `computer.stopDesktopInput` cancels every open `desktop` invocation on the Device. Any member may
  stop, because stopping only takes control away. The Agent's answer is `cancelled` and tells it to
  stop using `desktop` there and explain what it was doing.
- A cancelled `drag` may leave the button logically down until the next real mouse event, because
  agent-desktop cannot release held input outside a session.
- Turning the setting off mid-command does not stop that command; the next is refused.

## App

Settings → Devices → [Device] shows missing macOS permissions, then Access with two switches:
Shared and Computer use (macOS only). Turning either on is disabled for non-attachers. While an
agent drives the Device the section shows who and offers Stop Agent Input. A member who opens a
Device page they cannot see (from a refusal link) reads who attached it and who can change it.

## What the setting guards

Computer use is per-Device consent for the `desktop` tool. It is not a sandbox. An agent whose
Machine is a Device already runs `bash` there with the machine user's full power. The gate on that
power is which Device is the agent's Machine.

Within that model Haus keeps the consent path honest: agent-desktop is never on the `PATH` that
`bash` invocations get, and only `desktop` invocations run it.

## macOS permissions

agent-desktop needs Accessibility and Screen Recording. macOS charges both to the responsible
process, so Haus Computer ships as `Haus Computer.app` (`chat.haus.computer`; development builds
are `chat.haus.computer.dev`, so they never replace the release grant). Rules:

- Every attachment daemon, agent-desktop, `screencapture`, and `bash` child runs under the app's
  LaunchAgent and inherits it.
- CLI commands run from a terminal never spawn attachment daemons, which would be charged to the
  terminal. They load or kickstart the LaunchAgent.
- Haus never runs agent-desktop's `permissions --guide`; its drag-to-add panel has no drop target
  on macOS 27.3.
- Readiness is probed in a fresh `agent-desktop permissions` process every time, because a grant is
  invisible to a process that started before it. Each daemon probes with its inventory and every
  minute and resends only on change.
- The Device page shows one row per missing permission with Open Settings and a setup modal whose
  steps come from `computerUsePanes`.
- Grants never carry over to a new holder. When the resident executable moves, a
  `computer-use-permissions-moved.json` marker makes the Device page say macOS asks again; the first
  probe that sees both granted removes it.
- agent-desktop is embedded in every Computer at a pinned version and SHA-256
  (`agent-desktop-binary.ts`), extracted under `<data-root>/tools/agent-desktop/`, and never looked
  up on `PATH`. `__release-check` verifies the embedded copies.

## Deferred

Computer use on Linux, Windows, and cloud machines; desktop recordings and live view; Stop Agent
Input in the tray; detecting a person's own input; anything on a locked Mac; a Keep awake setting.
