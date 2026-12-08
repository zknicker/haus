---
summary: GitHub Triggers contract. The App webhook endpoint, dedupe and routing, recovery from the delivery log, event matching, authoring refusals, the stored projection, the envelope, the automation chain budget, and failure modes.
read_when:
  - changing the GitHub webhook endpoint, delivery dedupe, recovery, or routing
  - changing the `github` Trigger kind, its filters, projections, cap, or problems
  - changing how Trigger wakes count toward the Agent chain budget
  - changing how Agents are taught to wire GitHub events or hand over webhook secrets
---

# GitHub Triggers

A `github` Trigger is a [Trigger](triggers.md) whose stimulus is a GitHub App webhook delivery
instead of a POST to a private URL ([ADR 0045](../docs/adr/0045-github-is-a-built-in-connection.md)).
It reuses the Trigger row, anchor, authoring paths, fire records, rate limiter, inbox delivery,
provenance, and fire history. It has no URL and no secret.

## Data model

Tables live in `apps/server/src/postgres/schema/` (`triggers`, `github_trigger_configs`,
`github_webhook_deliveries`, `github_delivery_cursor`). Invariants:

- `secret_hash` is non-null exactly for `kind = 'webhook'`.
- `repository_ids` and `repository_names` are non-empty exactly when scope is `repositories`, at
  most 50.
- Installations are tombstoned, never deleted, under a Trigger.
- Delivery rows store no payload and expire after seven days.
- A fire stores the [projection](#projection) as its payload with dedupe key `gh:<delivery guid>`.

## Endpoint

`POST /api/github/webhook` serves every installation. It runs before tRPC with no human session
and a raw body parser. It answers in this order:

| Status | Code | When |
| --- | --- | --- |
| `503` | `github_app_unconfigured` | no webhook secret configured |
| `400` | `invalid_github_headers` | missing event, delivery (at most 64 chars), or signature header |
| `413` | `payload_too_large` | body over `githubWebhookBodyLimit` (10 MiB) |
| `401` | `invalid_signature` | HMAC-SHA256 of the raw bytes does not match (constant-time) |
| `415` | `unsupported_media_type` | body is not JSON |
| `200` | `{ duplicate: true }` | delivery guid already `done` |
| `202` | `{ routed: <n> }` | accepted, including unknown installations and in-flight guids |

Every `202` looks alike, so the endpoint never reveals whether an installation is bound. GitHub
does not retry failures; [recovery](#recovery-and-the-development-pull) covers them.

## Ingest

`ingestGithubDelivery` in `apps/server/src/github/delivery-ingest.ts` is shared by the endpoint and
recovery:

1. Claim the guid as `processing`. A `done` row is a duplicate. A `processing` claim older than
   five minutes is reprocessed. Redelivery reuses the guid.
2. Lifecycle events reconcile the installation
   ([lifecycle](github-app-connection.md#lifecycle-reconciliation)), notify owners of Triggers that
   entered a problem, and finish. A reconcile that throws leaves the claim for recovery.
3. Route by installation id to an `active` installation. The first look takes no lock, so an
   unbound installation never touches a Server row. Ignored deliveries record a reason.
4. In one transaction, lock the Server row, repeat routing, and match armed, problem-free `github`
   Triggers. Every eligibility fact is read behind the lock, and grant changes, disconnect, sign-in
   start, and installation changes take the same lock. A stale access cache (over 24 hours) or a
   disconnected connection puts matches into `sign_in_required`; a lost grant puts them into
   `agent_access_revoked`. Matches over their rate limit are dropped and counted.
5. In the same transaction, record a fire and wake for each remaining match and mark the delivery
   `done`. Wakes dispatch after commit. Any failure rolls back everything and leaves the delivery
   for recovery.

There is no actor-based self-event filter. Agents write as the shared App bot or as their human,
so no payload field marks one Agent's own action. The [chain budget](#automation-chain-budget)
bounds loops instead.

## Recovery and the development pull

`apps/server/src/github/delivery-recovery.ts` reads the App's delivery log with the App JWT.
Recovered deliveries skip HMAC (the authenticated API is the proof) and ingest with
`source: 'recovery'`.

- A sweep pages newest first and stops after a page whose every entry is older than the cutoff
  (`watermark - 1 hour`). It never trusts one entry's position. Every kept entry not `done`
  locally is fetched and ingested once per sweep, whatever its GitHub status, because
  `status=failure` misses timeouts.
- The watermark advances to the sweep start, or to the oldest unresolved entry when earlier.
- A watermark older than GitHub's retention records a gap and logs `github.delivery_gap` at error
  level.
- An entry that fails `maxRecoveryAttempts` (5) sweeps running is recorded `done` as
  `recovery_abandoned` and logged, so one poisoned delivery cannot freeze the watermark.
- A failed list request fails the whole sweep and leaves the watermark.

Production sweeps every 10 minutes. Development (`HAUS_DEV_STACK=1` with App credentials) sweeps
every 10 seconds. The dev App posts to a sink, so every worktree pulls the same log and routes only
installations bound in its own database. No tunnel or per-developer App is needed.

## Events

The event allowlist, actions, filters, and required permissions are
`packages/haus-api/src/github-trigger-events.ts`. Matching is
`apps/server/src/github/trigger-matching.ts`. Rules:

- A Trigger has 1 to 10 match groups. Groups OR; filters within a group AND; values within a list
  OR. Exclusions override includes only in their own group. A delivery matching several groups
  fires once.
- A delivery matches only when its repository is in the installation's accessible set
  ([repository access](github-app-connection.md#repository-access)) and, for scope
  `repositories`, in the selection. Repository patterns only narrow; they never grant access.
- Branch and name patterns are case-sensitive globs (`*` within a segment, `**` across `/`, `?`
  one character). `@default` matches the repository default branch and fails closed when absent.
  Labels ignore case. A missing value fails include filters and never matches exclusions.
- `authors` defaults to `collaborators`. For pull requests, reviews, and issues that means
  `author_association` OWNER, MEMBER, or COLLABORATOR. CI events carry no association, so:
  `workflow_run` requires its head repository to be the base repository; `check_suite` and
  `check_run` require a non-null `head_branch` (which also excludes tag and detached-commit
  checks); `workflow_job` never passes `collaborators`, so it needs `authors: anyone`.
- `push`, `release`, and `deployment_status` take no `authors` filter. GitHub emits them only for
  actors with write or deploy access. `actors` and `actorsIgnore` narrow them.
- Comment events are not offered. An Agent replying as its human would wake itself on every reply.
  Adding them needs a causal marker Haus can observe.

## Authoring

- Create and update require an `active` installation, an owning Agent with the grant on its
  connection, a fresh access cache, the permissions its events need, and every selected repository
  accessible. Refusals are `BAD_REQUEST` with a leading code from `triggerRequestRefusalSchema`
  (`github_installation_unavailable`, `github_access_required`, `github_permissions_missing`,
  `github_repositories_unavailable`, `github_trigger_limit`) and name the fix.
- Repository names resolve to ids with the connection's user token before the authoring
  transaction. No GitHub call holds the Server lock.
- An installation holds at most `githubTriggerInstallationCap` (25) undeleted `github` Triggers,
  so delivery never truncates matches.
- A valid update clears the Trigger's problem and replaces the whole GitHub configuration while
  keeping ownership, anchor, and history.
- `rotate` on a `github` Trigger refuses with `trigger_has_no_secret`. `trigger.test` fires a
  sample projection marked `test: true` even while the Trigger has a problem.
- Preview runs the delivery matcher against cached repository scope without firing. It does not
  check readiness, status, rate limits, or chain budget.
- `github.repositories` names private repositories, so it is Owner or Admin only.
- The Agent routes take `github: { account, repositories, events }`. The Server resolves `account`
  (an org or user login) to its live installation. Refusals list the logins and repositories the
  Agent's grant does reach. There is no Agent route that lists installations or repositories;
  Agents use GitHub's hosted MCP tools.

## Projection

The Server stores a trimmed, event-specific projection, never the raw body
(`apps/server/src/github/event-projection/`). It is two-space JSON capped at 65,536 bytes: the
longest strings halve until it fits, so a stored projection always parses. A missing or mistyped
field projects to null rather than failing the delivery.

## Envelope

The `type=trigger` envelope adds one Server-built `GitHub:` line and `github-event=` and
`delivery=` provenance segments (`apps/server/src/github/trigger-envelope.ts`).

- The `GitHub:` line holds only lower-case GitHub vocabulary, `owner/name` repository names, and
  numbers, capped at 200 characters. A part that fails its shape is dropped.
- Branch and tag names are author-chosen text, so they never appear on that line. They stay in the
  indented excerpt with titles and bodies.
- `delivery=` keeps only `[A-Za-z0-9-]`.

## Rate limits

The per-Trigger limiter applies unchanged. Matches over budget are skipped and counted, never
answered `429`, because one delivery serves many Triggers. The App and CLI show the suppressed
count.

## Automation chain budget

`apps/server/src/agent-delivery/chain-budget.ts` applies to every Trigger kind:

- `agent:*` rows, the sources in `automationInboxSources` (`trigger`, `trigger_problem`,
  `crew_finish`, `drive_conflict`, `process_exit`, and others), and Issue items an agent caused are
  automation-authored. A drain made only of them increments `agent_chain_turns`. Any other row (a
  human message, reminder, claim assignment, a person's Issue change) resets it to 0.
- At `maxAgentChainTurns` (16) the drain holds. Rows stay queued and human input releases them.
- Below the ceiling, a drain starting more than 30 minutes after `agent_chain_advanced_at` starts
  from 0, so spaced fires never accumulate. An exhausted chain does not time out.
- Admission judges the drain that will run, not the whole queue. A Trigger row leads its own run,
  so a released chain drains the fire first (counting 1) and the person's message next
  (resetting). A reminder, claim assignment, or Issue change at the ceiling leads instead of the
  held fire and resets on settlement.

## Failure modes

A Trigger with a `problem` stays armed, does not fire, and says why. Entering a problem bumps
`version` and enqueues one notice to the owning Agent in the anchor Chat: inbox source
`trigger_problem`, concrete and bodiless, deduped on
`problem:<triggerId>:<problem>:<problem_since>`. Clearing notifies nobody.

| `problem` | Detected by |
| --- | --- |
| `installation_removed` | reconcile `404`, unbind, connection deleted ([removal](github-app-connection.md#removal-and-deletion)) |
| `installation_suspended` | reconcile sees `suspended_at` |
| `repositories_unavailable` | a selected repository left the installation or the user's access |
| `permissions_missing` | a required permission is absent (refused at create, detected on reconcile) |
| `agent_access_revoked` | the owner lost the grant (checked at match) |
| `sign_in_required` | the connection is not connected, or the access cache is over 24 hours old |

Reconciliation clears a problem once its cause is gone. Arming a `github` Trigger re-derives its
problem in the same transaction, so a Trigger disabled while its installation was removed comes
back `installation_removed`, never silently clean. Lazy auto-disable for an inactive owner or
unwritable anchor still applies.

## App UI

The kind picker offers GitHub beside Webhook, disabled until an installation is bound. The detail
panel shows the configuration, a problem banner with the fix, and the suppressed count, with no
secret, rotate, or curl.

## Agent CLI and Manual

- `haus trigger create --kind github --help` owns the GitHub vocabulary: events, which filter flags
  apply to which events, globbing, exclusions, and `--events-json`. There is no `github` CLI family,
  Manual topic, or recipe.
- A filter flag no listed event supports is an invalid argument. An unknown `--events-json` key
  fails naming the allowed keys.
- `haus trigger update` with GitHub flags replaces the whole configuration.
- The CLI sends the repository owner or `--org` login as `account` and looks nothing up. The
  Server's refusals carry the fix.
- The `trigger-webhook` recipe (`packages/agent-manual/src/corpus/`): an Agent never posts a
  webhook secret in any Chat, including a DM. It shares the URL and tells the requester to reveal a
  fresh secret in the App, or installs the secret at the destination with a tool. For GitHub events
  it points to a `github` Trigger.
