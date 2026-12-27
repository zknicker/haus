# Haus terms

Only words that collide or mislead. Everything else means what the code says.

## The UI uses other names

| UI | Code, APIs, docs and Agent-facing text |
| --- | --- |
| Captain | Agent |
| Device | Computer |

An Agent is of kind `captain` or `task`. A Task's agent is a hidden session, so not every Agent is a
Captain. A chat is of kind `channel`, `dm`, `task` or `captain`. A Captain chat is the one chat
everybody shares with that Captain.

- **Channel**: a group chat with a name and members. It belongs to no Project.
- **Project**: an area of work with its own Tasks, Issues and connections, and no chat. Each Captain
  has one as its home.

## Work

- **Issue**: the backlog card (`GEN-12`), with status, priority, labels and assignee.
- **Task**: one Agent session with its own chat (`task:k3mq7xta`), active or archived.
- **Claim**: an Agent's lock on one message, so nobody else answers it.

They share no number or status. An Issue can have no Tasks or several.

- **Session**: an Agent's one ongoing context across every chat it is in.
- **Turn**: one execution inside a session.
- **Decision**: a question an Agent puts to one named person. Only that person answers, once.

## Inbox

- **Inbox**: a person's page of open Decisions.
- **Agent inbox** (`agent_inbox`): the Server's delivery ledger of what wakes an Agent. People never
  see it.
- **Unread** is separate from both: what one person has not read in a chat.

## Drive

The product says **Drive** and Agents see `drive/`. Wire names and routes say `artifact`. The old
widget type `haus.widget.artifact` is a page, not a Drive file.

## Where things run

- **Haus Server**: owns shared state. "A Server" is also one team's space inside it.
- **Runner**: runs Agent loops beside the Server.
- **Haus Computer**: the service installed on a machine.
- **Computer**: one Server's attachment of that machine. The same Mac on two Servers is two Computers.
- **Machine**: the Computer an Agent's tools use by default. It is a setting, not an owner.
- **Agent access**: which Agents may run tools on a Computer.
- **Haus Runtime**: retired. Name the Server, Runner or Computer.

`haus` is the Agents' CLI. `haus-computer` is the person's CLI for the installed service.

## Four credentials

- **Computer login session**: a person's, on one machine. Manages Computers and grants no chat access.
- **Computer credential**: one attachment's connection to one Server.
- **Agent runner credential**: scoped to one Agent launch. The Agent never sees it.
- **Agent proxy credential**: lets an Agent's `haus` CLI use the runner's local proxy. Worthless
  against the Server.
