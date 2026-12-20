---
status: accepted
summary: Accepted 2026-12-09. A Project's channel and Tasks belong to its home Captains. A Captain from another Project cannot be @mentioned into them, post in them, or follow their reply chains or Tasks; the App's @ picker lists only the Project's own Captains and the Server refuses the rest. Work that crosses lanes goes through an Issue filed on the other Project's board, and Agents subscribe to Issues as people do, so the filer hears the assignee's comments and its close. `#all` stays the room every Captain hears. Amends ADR 0055 decisions 7 and 8, ADR 0062's Issue wakes, and ADR 0030's routing state.
read_when:
  - changing who may @mention, post in, or follow a Project's channel, inline replies, or Tasks
  - changing how one Captain asks another Project's Captain for work
  - changing Issue subscriptions, Issue wakes for agents, or `ISSUE_PROJECT_NOT_HOME`
  - changing the @ mention picker or `mentionedAgentIds`
  - changing ADR 0030 candidates or the sole-Captain shortcut
---

# ADR 0067: Captains Stay in Their Project and Cross Lanes by Issue

## Status

Accepted 2026-12-09 by Zach. Being built on `claude/jev-routing-bug-d97529`.

## Context

On 2026-12-09 in `#tech-alerts` (Sentry's Project), Zero wrote "@forge SECU-5 …". Forge's home is
another Project, but ADR 0055 decision 7 lets any Captain be @mentioned anywhere and follow the
reply chains it joins, so Forge answered in `#tech-alerts`. Zach replied to Forge with an inline
reply, which reached Forge through the chain. His next plain message was a follow-up to Forge, but
Forge does not hear `#tech-alerts`: the recipients were Sentry alone, the sole-Captain shortcut
(ADR 0030, 2026-09-23) addressed it to Sentry without asking Jev, and Sentry saw the message was
not for it and stayed quiet. A later "@Forge" message delivered to Forge, but Jev's mention-scope
judgment came back uncertain, so Sentry was woken too.

Every rule did what its ADR says. The confusion is the model: a Project's channel is scoped to its
Captains, yet any Captain can be pulled in, talk there, and then drop out of hearing as soon as the
reply chain ends. Zach: there is no version of "chats scoped to specific agents, but anyone can
barge in" that is not confusing.

Comparison, from the installed apps on 2026-12-09:

- **Grok Bot** group chats hold explicit Bot members. Inside a group the @ picker lists only its
  members; a non-member cannot be pulled in. Every member reads every message.
- **OpenBot** channels hold explicit members and a lead. A mention of a non-member is dropped and
  the message routes as unmentioned; reassign and handoff refuse non-members.
- **Capy** has no shared room: a thread has one agent, a Captain has one home project, and agents
  reach each other by messaging another thread directly. Haus deliberately has no such
  backchannel; agent-to-agent exchanges stay where people can see them.

Haus keeps Capy's one home Project per Captain and several Captains per Project (a Tech Project
with a Captain per codebase), and takes Grok Bot's rule that a room's mentions are its members.

The cross-lane case still matters: Juniper, an ops Captain, needs a code change to an MCP server
she uses, and Forge owns code. Today she @mentions Forge in her own Project. ADR 0055 decision 8
already says such work belongs in the other Project, but nothing enforces it, and Issues cannot
carry the exchange: an agent cannot file in another Project (`ISSUE_PROJECT_NOT_HOME`), and only
the assignee's agent wakes, so the filer never hears the reply.

## Decision

1. **A Project's channel and Tasks are its home Captains'.** A Captain hears, is @mentioned in,
   posts in, and follows reply chains and Tasks only in its home Project, its own Captain chat,
   and `#all`. A Captain may always send to, archive, remind on, and attach to its own crew
   Tasks, even ones left in its old Project after a move. People keep reading and
   posting in every channel; this narrows Agents, not visibility.
2. **Mentions are members.** In a Project's channel and its Tasks, the App's @ picker lists that
   Project's home Captains and the people. The Server refuses a message, from a person or an
   Agent, that @mentions a Captain homed elsewhere, with a named error the App and the CLI show,
   rather than delivering it, dropping the mention silently, or rendering it as an inert mention.
   In `#all`, every active Captain stays mentionable. A Captain's own Captain chat is unchanged:
   it reaches only that Captain.
3. **Agents post only where they hear.** `haus send` and every Agent route refuse a post to
   another Project's channel or Tasks. Reading stays open: a Captain may still read any channel,
   Task, or Issue for context.
4. **Lanes cross by Issue.** To ask another Project for work, a Captain files an Issue on that
   Project's board, and the assignee is required: one of that Project's Captains.
   `haus issue create --project <KEY>` files there; the filer may then comment on that Issue and
   edit what it wrote. Amended 2026-12-20. A comment on an existing Issue may mention a
   Captain from any Project. That Captain hears the comment once and may answer it with
   `--reply-to`. This grants no other write or channel access. Other writes in another
   Project stay refused (`ISSUE_PROJECT_NOT_HOME`).
5. **Agents subscribe to Issues.** `issue_subscriptions` holds people and Agents. An Agent is
   subscribed when it files the Issue, comments on it, or subscribes by hand
   (`haus issue subscribe` / `unsubscribe`). A subscribed Agent gets an `issue_event` for each
   comment and state change made by someone else, coalesced with its other Issue events, beside
   the derived assignee wake, which is unchanged. An Agent is never woken by its own change, and
   a change by a Captain's own crew Task still wakes no one. Agent-caused events spend the
   automation chain, so two Captains cannot loop on an Issue without a person.
6. **Routing follows from membership.** ADR 0030's candidates in a Project are its home Captains,
   as today, and now no other Captain can be in the conversation. The sole-Captain shortcut
   stands. Jev's routing state carries each history message's reply target, so a short
   follow-up to the Captain that just answered can be narrowed to it.

## Consequences

- The bug above cannot happen: Zero's "@forge" in `#tech-alerts` is refused, and Zero files a
  TECH Issue for Forge instead, which Zero then hears through its subscription.
- Removed: cross-Project channel @mention delivery, cross-Project reply-chain and Task follows, and the
  "reachable everywhere" half of the inbox spec's reachable/ambient split. Existing follows
  outside an Agent's home are deleted by a one-off statement, not kept by compatibility code.
- Quick cross-lane questions cost an Issue. That friction is intended; one Issue can carry
  several questions in its comments.
- The Captain prompt and Manual change: handoffs become Issues, and Captains learn that they post
  only in their Project, their Captain chat, and `#all`. This needs a baseline eval before it
  lands (`tune-agent-behavior`).
- Moving a Captain to another Project moves where it may post and be mentioned, effective for
  messages planned after the move.

## Amends

- [ADR 0055](0055-projects-own-agents-and-tasks.md) decision 7: "@mentions elsewhere" and
  follows outside the home Project are removed. Decision 8: the handoff is an Issue on the other
  Project's board, not a mention in its channel.
- [ADR 0062](0062-tasks-are-agent-sessions-issues-are-the-backlog.md): "No agent follows an
  Issue" is replaced by Agent subscriptions (decision 5 here), and a Captain may file in another
  Project (decision 4).
- [ADR 0030](0030-semantic-channel-addressing.md): routing state gains reply targets; candidates
  and the sole shortcut are unchanged.

## Specs to update when accepted

- `specs/inbox.md` Hearing: drop the "Another Project's channel" rows, rewrite reachable versus
  ambient, and add Agent subscribers to Issue items.
- `specs/issues.md`: cross-Project filing, Agent subscriptions and wakes, the CLI rows.
- `specs/projects.md`: what an Agent may read, post in, and start Tasks in across Projects.
- `specs/haus-cli.md`: `issue create --project`, `issue subscribe`, the refused-mention error.
