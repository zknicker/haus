---
summary: How Haus environment values are declared in .env.schema, stored in 1Password, resolved per lifecycle by Varlock, and delivered to the dev stack, tests, releases, and the hosted Server.
read_when:
  - adding, renaming, rotating, or removing an environment variable
  - wiring a new consumer (script, workflow, cloud agent, service) to a credential
  - a value resolves empty, a deploy refuses to run, or `env:contract` fails
---

# Environment and secrets

Haus has no `.env` step. The committed root [`.env.schema`](../../.env.schema) is the contract: each
variable's name, type, sensitivity, purpose, and the `op://` reference each lifecycle resolves.
[Varlock](https://varlock.dev) is the only loader, in development and in production. Read the
schema's comment on a variable before you change it.

## Lifecycles

`VARLOCK_ENV` selects one, and any other value fails at load.

| Lifecycle | Resolves from | Used by |
| --- | --- | --- |
| `development` | the `Development` vault | the dev stack, cloud agents, operator commands |
| `production` | the `Production` vault | the Mac mini deploy job only |
| `test` | fake but well-shaped literals in the schema | every test lane and `env:check`, with no 1Password access |

The 1Password account is `knickerbockerventures.1password.com`, and the vaults are the access
boundary. Release credentials live in a separate `Tooling` vault. Local release operators read it
through the desktop app; the Release workflow uses its own read-only identity for it, and no
deploy, Quality, cloud agent, or product runtime identity can read it.

## Who reads what

People and supervised local agents authorize through the 1Password desktop app. Each unattended
consumer has its own read-only token in a bootstrap slot:

| Slot | Filled by | Reads |
| --- | --- | --- |
| `DEPLOY_AGENT_PRODUCTION_OP_TOKEN` | the `GH_DEPLOY_AGENT_PRODUCTION_OP_TOKEN` repository secret, on the mini's runner | `Production`, `Development` |
| `CLOUD_AGENTS_DEVELOPMENT_OP_TOKEN` | a Cursor account Runtime Secret and a Claude cloud environment variable, fleet-wide | `Development` |
| `CI_OP_TOKEN` | the same repository secret, mapped only by Quality | `Development` |
| `RELEASE_AGENT_TOOLING_OP_TOKEN` | the `GH_RELEASE_AGENT_TOOLING_OP_TOKEN` repository secret, mapped only by Release target jobs | `Tooling` |

The slots are `@internal`, so a plain `varlock run` never passes them to a child process.

## Context switches

Machinery credentials resolve only behind an explicit switch, so the Vite build, the dev stack,
the Server, and the test lanes never contact 1Password for them:

- `HAUS_RESOLVE_INSTALL_TOKENS`: the licensed registry credentials, set by
  `scripts/setup-worktree.mjs` and the Quality workflow.
- `HAUS_RESOLVE_RELEASE_TOKENS`: Apple, S3, and Computer signing credentials, set by the
  `release:*`, `computer:release`, and `publish:desktop` scripts. It also leaves every product
  runtime credential undefined, so release jobs stay on their Tooling-only identity.

Release commands use `varlock run --include-internal`, because every release credential is
`@internal`.

## Delivery to the hosted Server

The hosted Server never runs Varlock. On every deploy, `scripts/render-server-env.ts` renders
`config/server.env` (mode `0600` plus one ACL entry) from the names the Server's typed env module
validates, and `scripts/verify-deployed-secrets.ts` reads it back names-only. Both take the set from
`deliveredEnvironmentNames` in `scripts/lib/env-schema.ts`. A deploy-time credential such as
`HAUS_DATABASE_MIGRATION_URL` stays outside that set: the deploy job uses it, and the Server never
receives it. Why the contract comes from the deploy workflow's revision is in
[Haus Server deployment](haus-server-deploy.md#where-the-contract-comes-from).

## Commands

| Command | Does |
| --- | --- |
| `bun run env:check` | Validates the schema in the `test` lifecycle, offline |
| `bun run env:contract` | Checks names across the schema, Server, release scripts, launchd, and workflows |
| `bun run env:load` | Resolves the current lifecycle and prints it with secrets masked |

## Rules

- Add a variable to `.env.schema` with an explicit `@sensitive` or `@public` marker and an arm for
  every lifecycle, including a `test` arm, or the offline lanes break. A `VITE_` variable is inlined
  into the public App bundle, so it is always `@public`.
- A value the dev stack derives per worktree (ports, state roots) is a contract between our own
  processes, not a schema item. Its development arm is `undefined`, never `""`: the Server's zod
  schema treats an empty string as present and rejects it.
- An optional 1Password field uses `fallback(op(…), undefined)` so an empty field reads as absent.
- Deployment-only switches such as `HAUS_MCP_ALLOW_PRIVATE_NETWORKS` never become App or database
  settings: a Server admin is not a deployment operator.
- Never commit a `.env`. Varlock loads it above the schema, and the deploy job refuses to run when
  one exists.
- To rotate, change the value at the provider, update the 1Password item, redeploy, verify, then
  revoke the old value. Names stay stable, so the repository does not change.
