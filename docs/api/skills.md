---
summary: Skill API contracts. The Agent's `haus skill` routes, the Computer's skill report, operator import, the operator SKILL.md relay, and the host skill preview, with who may call each and what the Server never stores.
read_when:
  - changing Agent skill routes, `agent.importSkill`, `agent.skillFile`, `agent.updateSkillFile`, `agent.deleteSkillFile`, or `computer.skillFile`
  - changing what a Computer reports about skills
---

# Skills API

The product view lives in [Skills](../features/skills.md) and the contract in
[Skills](../../specs/skills.md). Shapes live in `packages/haus-api/src/` and the procedures in
`apps/server/src/haus-api/agent/` and `apps/server/src/haus-api/computer/`.

## Agent routes

`packages/haus-api/openapi.yaml` describes `GET /api/agent/skills` and its `view`, `create`,
`patch`, `write-file`, and `delete` routes, each bound to the calling Agent's own library. No
Server route serves them today ([Skills](../features/skills.md#edit-a-skill)).

## Computer report

A Computer's attachment report carries metadata only: the importable host skills, each Agent's
library entries with a content hash, and the latest import outcomes. The Server keeps the latest
report for offline display and never stores skill bytes.

## Operator calls

All of these are Owner or Admin only, recheck membership on every call, and carry content only
through the live Server-to-Computer relay. The Server never writes skill content to PostgreSQL or
logs.

- `agent.importSkill` takes a reported source id. The Computer resolves it against a fresh local
  scan, records acceptance durably, and returns `accepted`. It copies the bundle after any running
  turn settles and reports `applied` or `failed`. Accepted work survives a reconnect.
- `agent.skillFile`, `agent.updateSkillFile`, and `agent.deleteSkillFile` read, replace, or delete
  one Agent copy's `SKILL.md`. Writes carry the expected bundle hash, and a stale hash returns a
  conflict instead of overwriting.
- `computer.skillFile` previews a host skill's `SKILL.md` by its opaque source id; no path crosses
  the wire. A missing source is `NOT_FOUND`, an oversized or unreadable file
  `UNPROCESSABLE_CONTENT`, and an offline Computer `SERVICE_UNAVAILABLE`.

Successful changes arrive as an ordinary Computer report, which refreshes App caches. Nothing
polls.
