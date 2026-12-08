---
summary: An Agent's loop runs on the Server in a sandboxed runner, on the Claude Agent SDK for Claude plans and Pi for every other model. Each Agent has a changeable Machine where its tools run by default, and every machine tool takes an optional per-call `computer` target. A Device is Private or Shared, computer use is one switch, and only the attacher turns either on. The Server holds model logins.
read_when:
  - changing where an Agent's loop runs, its harnesses, or where its session is stored
  - changing an Agent's Machine, moving an Agent, or what an Agent can do while its Machine is offline
  - changing which Devices a tool call may target, Device access (Private or Shared), or the computer use switch
  - changing the Agent's tools, the invocation contract, timeouts, offline answers, refusals, or the invocation ledger
  - changing which harness an Agent runs on, or who holds model logins
  - changing agent-desktop, agent-browser, computer use, or local MCP support
status: accepted
---

# ADR 0057: Agents Run on the Server, and Machines Run Their Tools

## Context

Each Agent's session used to run inside a vendor CLI on one Computer. If that Mac slept, crashed,
or ran out of memory, the Agent stopped, and moving an Agent lost its session. Every tool call
went to the Agent's own Computer, so when a person asked for a screenshot of their MacBook, the
call went to the Mac mini. Capy and Amp run the agent loop on their servers and use machines only
for tools, and both let one tool call reach another device.

## Decision

1. **The loop runs on the Server** in a sandboxed runner process with its own container, no
   database credentials, and no Server secrets. It reaches Haus only through a scoped API. The
   runner must not import Server internals.
2. **Two harnesses.** The Claude Agent SDK runs Claude plans with its native tools off and Haus
   tools bridged in. Pi runs every other model. Each keeps sessions in native storage on the
   runner's persistent volume, backed up with the Server's data. Each Agent is pinned to one
   harness. Switching harness is an explicit reset to a fresh session built from Drive's rules
   and memory, with no constructed briefing. One endless session per Agent stands
   ([ADR 0011](0011-agents-own-one-global-session.md)).
3. **An Agent has a Machine** (`agents.computer_id`): the Device its machine tools run on when a
   call names no target, and where a Captain's `drive/` folder syncs. It is a working setting,
   not where the Agent lives. It is set at creation and changed in the Agent's settings, never
   from a chat composer, because a change moves the default in every chat. A change applies
   between turns, needs the destination's consent (it is Shared, or the person changing it
   attached it), flushes Drive ([ADR 0054](0054-drive-holds-what-agents-know-and-follow.md)),
   and bumps a placement generation that refuses work started under the old one. Worktrees and
   uncommitted work stay on the old Mac.
4. **Per-call target.** Every machine tool takes an optional `computer` field, an id or unique
   name. Only the Server resolves it, within the Agent's Server; an unknown or ambiguous name
   refuses. The default is the Machine, and an explicit target never falls back to it. There is no
   sticky switch. A result or refusal from another Device names that Device.
5. **Device access is Private or Shared** (`computers.agent_access_scope`). Private lets only
   agents whose Machine it is run tools there. Shared also lets every live Captain on the Server
   run tools there through the per-call target. A Task runs only on its own Machine.
6. **Computer use is one switch** over every agent Access allows. Only the attacher turns Shared
   or computer use on, because widening lets other agents run as the attacher's machine user. The
   attacher, an Owner, or an Admin turns them off, which fences the agents it bars.
7. **Tools.** `bash` and `str_replace_based_edit_tool` for Claude and most models; `shell`,
   `apply_patch`, and `view_image` for GPT models. Haus actions are the `haus` CLI, which the
   runner runs itself. Server-held remote MCP, agent-browser, and agent-desktop sit behind the one
   `execute` tool. User-configured local MCP servers are descoped.
8. **A machine offline is not an Agent offline.** A call to an offline Device answers "offline" at
   once. The Agent still talks, plans, uses Drive, and runs tools on other Devices it may reach.
9. **Every invocation has an id** and is ledgered. The Device records a call as accepted before
   running it, so a call whose acknowledgement was lost never runs twice. A crash mid-command
   leaves the outcome "unknown," and Haus never reruns it. Each call carries a start deadline,
   timeouts, cancellation, and output limits.
10. **The Server holds model logins,** configured in Settings → Models: a Claude setup-token,
    device-code sign-in for ChatGPT and SuperGrok plans, and API keys for other providers. Each
    provider can hold several named connections. Logins are encrypted at rest and sent to the
    runner, which keeps them in memory only.
11. **No in-chat permission prompts.** Settings grant; conversations ask. A refusal names the
    setting and links to the Device page.

## Consequences

- Durability no longer depends on one Mac. Only tool calls do.
- Credentials never ride tool arguments, and the runner never reads its environment or disk for a
  login.
- Rejected: sessions in Postgres (pays off only with several runners), the harness on the
  machine (dies with the Mac), a Machine picker in the composer (a sticky switch across every
  chat), dropping the per-call target, a per-person Device policy (Agents have no owner), and
  in-chat "Allow once" (stalls the one session and needs rules for who may press it).
- Deferred: a cloud Machine, no Machine at all, and Capy's "Continue on" across Macs.
