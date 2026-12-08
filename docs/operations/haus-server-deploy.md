---
summary: How the single-node Haus Server at haus.chat is built, deployed, supervised, backed up, restored, set up on a new host, and rolled back, including the runner container and migration rehearsal.
read_when:
  - deploying or operating the hosted Haus Server
  - changing haus.chat ingress, PostgreSQL roles, or the delivered Server environment
  - preparing a Haus Server release artifact
  - adding a PostgreSQL migration or rehearsing migrations against production
  - backing up or restoring the hosted Haus Server's database or runner volume
  - running or proving the Agent runner container and its network deny
---

# Haus Server deployment

`haus.chat` is one Server on the Mac mini. Cloudflare provides DNS, TLS, and a named Tunnel only.
The Tunnel sends `https://haus.chat` to `http://127.0.0.1:18791`, where the Server serves Haus App,
tRPC over HTTP and WebSocket, and `/healthz`. A Cloudflare Redirect Rule sends `www.haus.chat/*` to
the apex. PostgreSQL, attachments, and jobs stay on the mini. Vercel is the domain registrar only.

The Server has no configured public origin. It derives the public [Trigger](../api/triggers.md) URL
from `x-forwarded-host` or `host` and `x-forwarded-proto`, so any ingress in front of it must
forward the external host and scheme. Cloudflare's Tunnel does.

## Release artifact

The Server and web Haus App are one `server` target. Merging a release PR that selects it runs the
`Release` workflow, which publishes the artifact and then calls `Deploy Haus Server` through the
protected `production` Environment. That Environment has no required reviewers and accepts only
`main`: the reviewed release PR is the human gate. Check both settings before merging a Server
release. The Release workflow's public check (release version on the Server and App, plus
`/healthz`) is the proof of success.

`Deploy Haus Server` runs on the mini's self-hosted runner. It takes the exact Haus `vX.Y.Z`,
Server artifact `X.Y.Z`, and source SHA, and rejects anything else. In `deploy` mode it downloads
and checksum-verifies the archive, then installs it to `releases/<full source SHA>`; `activate`
switches to an already installed release. Both modes then render `config/server.env`, run the
candidate's migrations, switch `current` through the activation helper, prove local and public
health, and roll back to the previous SHA on failure. Use manual dispatch only for recovery.

The Apple Silicon archive holds the compiled deploy operation, Server operations, Haus App, the
migration runner and SQL, the launchd plists, the activation sudoers rule, Colima boot assets, and
the hosted MCP packages ([Hosted MCP](hosted-mcp.md)). It holds no environment file and no secret.
The mini never installs dependencies or rebuilds the Server. Connector degradation turns `/healthz`
`degraded`, which fails release verification.

## Where the contract comes from

The deploy job checks out its own revision, not the released one, and renders `config/server.env`
from that revision's `.env.schema` under varlock ([environment](environment.md)). So a rollback to
an older release still gets a contract. Before rendering, it reads the released revision's
`apps/server/src/config/env.ts` from git and refuses to render unless the name sets match, naming
both sides of any drift. To deploy a release whose names differ, cut a release from a revision
whose contract matches, or place `config/server.env` by hand before activating it.

## Host and container ownership

The checkout at `/Users/zknicker/srv/haus` stays owned by `zknicker`. Host-only state lives beside
it: `backups/`, `config/`, `data/`, `logs/`, `releases/`, and `current`. Keep those names in
`.git/info/exclude` and never run `git clean`.

| Identity | Owns | May read |
| --- | --- | --- |
| `_haus_server` | `data/attachments` | `current`, `config/server.env` |
| `_haus_tunnel` | no application state | `config/cloudflared.yml`, Tunnel credential |

- The deploy root holds no `.env`: varlock would load it above the schema, and the deploy job
  refuses to run when one exists.
- `config/server.env` is mode `0600`, owned by `zknicker`, with one ACL entry granting
  `_haus_server` read. The migration credential resolves from 1Password during the migration step
  only.
- The only privileged executable is `/usr/local/libexec/haus/activate-haus-server`, root-owned
  along its whole path. It takes one full source SHA, switches `current`, restarts
  `com.haus.server`, checks local health, and rolls back. Everything else runs unprivileged.
- The Server and PostgreSQL listen only on loopback.

PostgreSQL runs from `apps/server/compose.yml` in Compose project `haus`: container
`haus-postgres`, volume `haus_postgres_data`, `127.0.0.1:5438:5432`, pinned PostgreSQL 16 Alpine.
The deploy job brings it up under `varlock run` only when it is absent or unhealthy. Never expose
it through Tailscale Serve or Funnel, and never enable a host PostgreSQL service.

## Agent runner container

The runner is the `haus-runner` service in the same Compose file, behind the `runner` profile. The
deploy job builds `apps/runner/Dockerfile` from the release tree as `haus-runner:<release sha>` and
recreates the container after the Server proves health. By hand:

```bash
bunx varlock@1.16.1 run -- docker compose -f apps/server/compose.yml -p haus --profile runner up -d --build --force-recreate --wait haus-runner
```

- It has a 4 GB memory limit with no swap, sized for `HAUS_RUNNER_MAX_CLAUDE`
  ([capacity](../../specs/runtime-drivers.md#capacity)), so a spike kills the runner, not
  PostgreSQL. The Colima VM needs that plus PostgreSQL's share.
- The token comes from the `Agent Runner - Haus` Production item, and the Server holds the same
  `HAUS_RUNNER_TOKEN`. Model logins come from the Server, never the container environment.
- The container reaches the Server through `host.lima.internal`, which Lima forwards to the Mac's
  loopback. Docker's `host-gateway` names the VM's bridge on Colima and does not work.
  `HAUS_RUNNER_SERVER_URL` overrides the default URL on another host.
- The entrypoint installs an outbound deny for PostgreSQL ports and private, link-local, and CGNAT
  ranges, except the Server's own address, then drops to the unprivileged `haus-runner` user. It
  resolves the Server host once, so restart the container after the host address changes.
- The `haus_runner_data` volume holds each Agent's harness session. Losing it costs session
  context, not Haus history. `docker compose -p haus down` without `--volumes` keeps it.
- The deploy keeps the previous `haus-runner:<sha>` image as the rollback target.

Every deploy proves the deny from inside the container and fails on any failed check:

```bash
docker exec -u haus-runner haus-runner /app/apps/runner/container/prove-network-deny.sh
```

If the start or the proof fails, the workflow removes the new container and restores and re-proves
the previous image. The Server stays on the new release.

## PostgreSQL roles and migrations

Three roles:

- `haus_bootstrap` owns the database, runs the one fresh bootstrap, and is the migration login.
- `haus_runtime` has `CONNECT`, schema `USAGE`, and table DML only.
- `haus_backup` is read-only. Every migration re-grants it.

Bootstrap once against an empty production database:

```bash
HAUS_DATABASE_BOOTSTRAP_URL='postgres://haus_bootstrap:…@127.0.0.1:5438/haus_production' \
HAUS_DATABASE_BACKUP_ROLE=haus_backup \
HAUS_DATABASE_RUNTIME_ROLE=haus_runtime \
/Users/zknicker/srv/haus/current/bin/haus-server-bootstrap
```

The migration and runtime URLs live in the `Postgres - Haus` Production item. Startup never runs
DDL. A migration failure leaves the previous release active.

Generate a migration whenever `apps/server/src/postgres/schema/` changes, then review and commit the
SQL and metadata. Never use `drizzle-kit push` against production.

```bash
cd apps/server
bun run db:generate -- --name=<short-name>
bun run db:check
```

Migrations are forward-only, and application rollback does not reverse them. When a migration
leaves the previous Server unable to run, recovery is a forward fix: say so in the release PR and
take a fresh [backup](#backups) right before merging. Drizzle applies every pending migration in
one transaction, so a migration that sets `SET CONSTRAINTS ALL IMMEDIATE` must end with
`SET CONSTRAINTS ALL DEFERRED` (`bun run lint` checks this).

### Migration rehearsal

A PR that adds or edits a migration, and every release PR that ships the Server, rehearses the
unapplied migrations against a copy of production before merge:

```bash
bun run release:rehearse-migrations -- --ref <PR head SHA>
```

It SSHes to the Server host with `~/.ssh/macmini_tailscale` (`--host` and `--identity` override),
restores a `pg_dump` of production into a throwaway container with no network, applies every
migration after the newest applied one in one transaction, checks every deferred constraint, rolls
back, and removes the container. It never writes to `haus-postgres`. A failure prints the
PostgreSQL error after the failing migration's notice and blocks the merge: paste it into the PR.
Rehearse again after a merge brings new migration files.

## Supervision and health

A shared system LaunchDaemon runs the `ensure-colima.sh` profile as `zknicker` at boot and every
minute, so Colima and its `restart: unless-stopped` containers recover without a login:

```bash
sudo /Users/zknicker/srv/haus/current/operations/install-colima-boot
```

It disables the duplicate login-scoped LaunchAgent. To return to login-scoped recovery, run
`operations/rollback-colima-boot`; a cold boot then needs an interactive login, because automatic
login is off. Keep this host change separate from Haus release rollbacks.

Install `com.haus.server.plist` and `com.haus.tunnel.plist` from `apps/server/launchd/` as system
daemons. The Tunnel runs by its UUID, `401d3f59-5e0a-43e8-bd1a-b29237e9cc74`, with metrics on
`127.0.0.1:20242`. `run-server` sources the rendered `config/server.env` and runs the Server binary
directly, because re-entering varlock at boot would resolve the schema under the development
lifecycle. Run the first deployment before rebooting, so the activation helper bootstraps the
Server label only after `current` points at a verified release.

`/healthz` reports reminder and hosted MCP health. Connector recovery returns `degraded`;
unavailable PostgreSQL returns HTTP 503 with `postgres_unavailable`.

## Backups

The Server host keeps local backups only. A lost mini loses its backups too.

The `com.haus.local-backup` LaunchDaemon runs `current/operations/backup-haus` as `zknicker` every
night at 03:30. It dumps `haus_production` inside `haus-postgres` as `haus_backup`, checks the dump
with `pg_restore --list`, archives the `haus_runner_data` volume beside it, publishes
`backups/nightly/<UTC stamp>/` atomically, hard-links the first backup of each ISO week into
`backups/weekly/`, and keeps 14 nightlies and 4 weeklies. The dump and the archive are seconds
apart, not one snapshot.

Success is one `haus-backup ok …` line in `logs/backup.log`. A failure names its step in
`logs/backup.error.log` and leaves no partial backup. A leftover `backups/.lock` from a killed run
blocks later runs until you remove it.

Verify that the latest backup restores (pass a directory to check an older one):

```bash
/Users/zknicker/srv/haus/current/operations/verify-haus-backup
```

### Restore

Restoring replaces production data, so it needs the operator's explicit approval. Stop the
Computers and the Server, then:

```bash
backup=/Users/zknicker/srv/haus/backups/nightly/<stamp>
sudo launchctl bootout system/com.haus.server
docker exec haus-postgres dropdb -U haus_admin haus_production
docker exec haus-postgres createdb -U haus_admin -O haus_bootstrap haus_production
docker exec -i haus-postgres pg_restore -U haus_admin -d haus_production \
  --role haus_bootstrap --no-owner --exit-on-error <"$backup/haus.dump"
```

Start the Server with `sudo launchctl bootstrap system /Library/LaunchDaemons/com.haus.server.plist`
and check `/healthz`. With the runner stopped, restore `runner-data.tar.gz` into
`haus_runner_data`:

```bash
docker run --rm --network none -v haus_runner_data:/data \
  -v "$backup":/backup:ro --entrypoint sh \
  "$(docker inspect --format '{{.Config.Image}}' haus-postgres)" \
  -c 'rm -rf /data/* && tar -xzf /backup/runner-data.tar.gz -C /data'
```

### Install the backup job

Releases never install privileged launchd jobs. Install once per plist change:

```bash
sudo /Users/zknicker/srv/haus/current/operations/install-local-backup --dry-run
sudo /Users/zknicker/srv/haus/current/operations/install-local-backup
/Users/zknicker/srv/haus/current/operations/backup-haus
/Users/zknicker/srv/haus/current/operations/verify-haus-backup
```

The installer refuses to overwrite a different installed plist. To remove the job, run
`sudo launchctl bootout system/com.haus.local-backup` and delete its plist; the backups stay.

## Set up a new host

Record every path, identity, database, Tunnel id, DNS route, secret source, and rollback release
first. Each step needs the operator's explicit approval before it changes the host or Cloudflare.
Never delete old state or overwrite a database.

1. Clone or fetch the repository at `/Users/zknicker/srv/haus`, with the host-only roots in
   `.git/info/exclude` and no `.env`.
2. Confirm the self-hosted runner can run `Deploy Haus Server`, without general root authority.
3. Check the host architecture, free loopback ports, and current services.
4. Install PostgreSQL client and cloudflared versions without a host PostgreSQL service, then the
   Colima boot daemon.
5. Bring PostgreSQL up from `apps/server/compose.yml` under `varlock run`.
6. Create the service identities and the `config/`, `data/`, `logs/`, and `releases/`
   permissions. Each identity gets traverse-only access to `/Users/zknicker` and
   `/Users/zknicker/srv`; check that neither is group- or world-writable.
7. Create the database and roles, run bootstrap, and store the runtime URL, migration URL, and
   container admin password in the `Postgres - Haus` Production item.
8. Own `config/` as `zknicker`, mode `0755`. The deploy job renders `config/server.env`.
9. Install the release's `bin/activate-haus-server` root-owned, mode `0755`, at
   `/usr/local/libexec/haus/activate-haus-server`, and `host-services/haus-server-activation.sudoers`
   root-owned, mode `0440`. That rule is the runner's only NOPASSWD command.
10. Dispatch `Deploy Haus Server` in `deploy` mode with an exact published release.
11. Inject the Tunnel credential, create the `haus-production` Tunnel routing only to
    `127.0.0.1:18791`, and check the local App, `/healthz`, API, and WebSocket.
12. Load the Tunnel, approve the `haus.chat` DNS route, and check sign-in and Server creation from a
    remote client.
13. Reboot once and prove PostgreSQL, Server, Tunnel, and sign-in recover.

## Rollback

Keep the previous full-SHA release and all state untouched. For a schema-compatible release, run
`Deploy Haus Server` in `activate` mode with an installed version; it never rebuilds. Activation
does not restore `config/server.env` or reverse a migration.

- Stop the database with `docker compose -p haus down` without `--volumes`. Never roll PostgreSQL
  back by deleting or overwriting its data.
- If a wider change fails, stop Tunnel ingress or restore its recorded route without touching
  application state.
- Capture redacted service status and logs before changing anything else.
- If the first activation on a host fails, the helper boots out the label it introduced before
  removing `current`. A failed bootout, or a label that was already loaded, leaves `current` on the
  failed release for diagnosis.
