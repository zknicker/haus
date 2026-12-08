---
status: accepted
summary: A hosted Haus Server is the durable tenant for collaboration, identity, and Agent configuration. Haus Computer is a local service on a person's Mac that attaches to Servers over an outbound socket and runs Agent tools there. The App talks to the Server directly.
read_when:
  - changing the Haus Server or Computer boundary
  - changing identity, membership, roles, invites, member removal, or Server deletion
  - changing App-to-Server or Computer-to-Server transport
  - changing Computer attachment, isolation, updates, or its data root
---

# ADR 0019: Servers Own Collaboration; Computers Own Execution

## Context

Haus began as a local app with its own server process and SQLite projection on one machine.
Raft's architecture splits a hosted server, which holds the team's durable state, from attached
computers, which execute. Teams need their state reachable when any one machine is asleep.

## Decision

**The hosted Server is the durable tenant.** It owns Chats, people, Agents, memberships, roles,
desired Agent configuration, Tasks, Issues, reminders, attachments, and every credential it
issues to Agents and Computers. A Server has a stable id, an immutable globally unique slug, and
an editable name. UI routes and Computer setup use the slug; stored relationships use the id.

**Identity.** Clerk authenticates people only. Haus stores its own users, memberships, roles,
and invites in PostgreSQL, and a Clerk user id is only an external reference. People hold Member,
Admin, or Owner; a Server always keeps at least one Owner. Agents are Server members without
Clerk identities.

- Owners and Admins invite by email: single-use, revocable, expiring after seven days. Accepting
  creates a Member membership and joins `#all`.
- Removing a person needs confirmation and revokes their access at once. Their authored history
  stays under a former-member identity. Agents and Computers they created stay.
- Deleting a Server is Owner-only and needs the exact slug typed. It disables the Server at once,
  revokes every credential, purges data asynchronously, and cannot be undone. The dialog warns
  that Haus cannot erase data from offline or lost machines.
- Deleting an Agent is permanent and confirmed. Its history stays under a tombstoned author.

**Haus Computer is the local execution service.** One installation keeps isolated attachments
to any number of Servers. One resident `haus-computer` service supervises one daemon per
attachment, and each daemon owns only its attachment's credential, socket, data partition,
working folders, and processes. Nothing crosses attachments. A Computer runs Agent tools
([ADR 0057](0057-agents-run-on-the-server-and-machines-run-their-tools.md)); Agent sessions run
on the Server's runner.

- **Transport.** Each attachment keeps one outbound WebSocket to the Server carrying typed
  frames. The Server never opens a connection to a Computer and never asks one for data a reader
  wants ([ADR 0048](0048-execution-journals-sync-to-the-server.md)). App reads use the Server's
  stored reports.
- **Shared compute.** A Computer is Server compute, not a private resource of the person who
  attached it. Attaching records that person and requires them to acknowledge it. Who may run
  what there is the Device's access setting (ADR 0057).
- **Login.** A machine-local login session authorizes management, and each attachment uses its
  own Server-scoped credential ([ADR 0022](0022-computer-login-sessions-authorize-management.md)).
- **Code and data stay apart.** The signed executable is disposable. Attachments, credentials,
  queues, logs, and working folders live in a stable data root that updates never replace,
  clean, or use as staging.
- **Updates are operator-triggered.** An Owner or Admin starts one from the App. The Computer
  downloads and verifies the signed release, stops admitting work, lets running invocations
  finish, restarts, and reconnects. A small stable bootstrap protocol carries version and update
  state, so an incompatible Computer attaches in `update-required` mode and can still be updated
  from the App. Release details are [ADR 0020](0020-computer-ships-as-a-signed-standalone-release.md).
- Haus Computer supports Apple Silicon macOS only.

**The App talks to the Server.** The App connects to the hosted Server over typed tRPC on HTTPS
and WebSocket. Electron is a thin shell with a narrow IPC bridge for windows, links, auth
storage, and desktop updates. No product operation goes through IPC.

**Two CLIs.** `haus` is the Agent-facing Server CLI. `haus-computer` installs, attaches,
updates, and controls the local service.

## Consequences

- Collaboration survives any one machine being offline.
- Mutations of desired Agent state return once the Server commits. Machines apply them
  asynchronously and report back; they never substitute a resource they lack.
- Haus adds no generic reliability framework. Delivery is a durable outbox with acknowledgements.
- External agents with their own logins are out of scope.
