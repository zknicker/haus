---
summary: A new Server starts with its first Owner and `#all` and nothing else. There is no onboarding Agent, setup gate, or onboarding channel. Home points Owners to New project, Add device, Settings → Models, and New Captain. The Manual stays for every Agent.
read_when:
  - changing what a new Server contains or what the first-run Home shows
  - changing Settings → Devices → Add device, or New Captain
  - proposing an onboarding Agent, a setup gate, or a reserved Agent identity
  - changing the development seed's demo Agents and Projects
status: accepted
---

# ADR 0059: Haus Starts Empty Without Cove

## Context

A special onboarding Agent, Cove, ran a setup gate, a private onboarding channel, a guided script,
and a locked identity, with its own Computer frames and tests. Every Agent already reads the
Manual, and a person can create a Project, connect a Device, and create a Captain from ordinary
settings. The special case cost more than it taught.

## Decision

1. **A new Server starts empty:** its first Owner and `#all`, with no Agents, Projects, or Devices.
   The App opens straight into the Server. There is no setup gate or setup phase.
2. **The first-run Home says what to do next.** It points Owners and Admins to New project, Add
   device, Settings → Models, and New Captain, in that order, since a Captain needs a home
   Project. Members wait.
3. **Connecting a Device lives in Settings** → Devices → Add device: the install and
   `haus-computer setup` commands, live progress, and plain repair copy.
4. **The first Captain is an ordinary Captain.** New Captain asks for a home Project and points to
   New project when there is none. New task with zero Captains points to New Captain.
5. **`#all` is the team room** ([ADR 0055](0055-projects-own-agents-and-tasks.md)). A new Agent
   greets there ([ADR 0028](0028-agents-create-agents-directly.md)).
6. **The Manual stays** for every Agent, including topic `app` for "where is X in the App" and
   the product answers onboarding used to give.
7. **There is no reserved identity.** No handle is reserved and no Agent is locked.

## Consequences

- Existing Coves became ordinary Agents, and existing onboarding channels became ordinary
  Projects, with history kept. Past turns keep their `onboarding` cause, which the App still
  reads; nothing writes it anymore.
- The development seed still creates Blippy, Tiny, `#all`, and `#product`.
- No replacement exists for the proactive onboarding script, the unprompted weekly review offer,
  or Cove's locked identity, on purpose.
