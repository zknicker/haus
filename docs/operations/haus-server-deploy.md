---
summary: How haus.chat runs on the Mac mini. Deploys, migrations and their rehearsal, the runner container, backups, restore and rollback.
read_when:
  - deploying, activating or rolling back the hosted Server
  - adding or editing a PostgreSQL migration
  - working on the runner container or its network deny
  - backing up or restoring production data
---

# Haus Server deployment

`haus.chat` is one Server on the Mac mini, behind a Cloudflare Tunnel to `127.0.0.1:18791`. Nothing
else is public: PostgreSQL (`127.0.0.1:5438`) and the Server listen on loopback only. The root is
`/Users/zknicker/srv/haus`, with `releases/<full sha>` and a `current` link.

- Never run `git clean` in the root, and never put a `.env` there. Its `config/`, `data/`, `logs/`,
  `backups/` and `releases/` are untracked production state.
- The Server builds public Trigger URLs from the forwarded host and scheme. Any new ingress must pass
  both on.
- Uploads stop at 100 MB in production, because of Cloudflare.
- The Tunnel runs by its UUID, so its name can change.

For access, logs and incidents see [troubleshooting](haus-server-troubleshooting.md).

## Deploys

Merging a release PR that publishes the `server` target deploys it. There is no second approval, and
the `production` Environment accepts only `main`. A merge, an artifact or a started job is not proof:
the release workflow's public check of the version and `/healthz` is.

Manual runs of `Deploy Haus Server` are for recovery. `deploy` downloads and activates a published
version, and `activate` switches to one still installed.

- The environment contract comes from the workflow's own revision, not the released one, so an older
  release can still deploy. Rendering stops if the two need different names.
- Activation goes through one root-owned helper, `/usr/local/libexec/haus/activate-haus-server`. It is
  the runner's only passwordless command. Releases never update it, the launchd jobs or the sudoers
  rule; an operator installs those.
- The installed desktop shell loads whatever App the Server serves. If `window.hausDesktop` changes,
  publish the desktop App first.
- A degraded hosted connector makes `/healthz` report `degraded` and fails the release check.
- The last step keeps the five newest releases plus the current and previous ones.

## Migrations

Edit `apps/server/src/postgres/schema/`, then generate and check:

```bash
cd apps/server && bun run db:generate -- --name=<short-name> && bun run db:check
```

- Never use `drizzle-kit push` on production.
- Rolling back the app does not reverse a migration. Prefer expand then contract, so the previous
  Server still runs. When a release must break that, say so in the PR: recovery is then a forward fix.
- Breaking changes ship without compatibility code. One-off scripts fix production data, and only with
  Zach's approval.
- All pending migrations run in one transaction. After `SET CONSTRAINTS ALL IMMEDIATE`, end with
  `SET CONSTRAINTS ALL DEFERRED`. Lint checks this.

### Migration rehearsal

Every PR that adds or edits a migration, and every release PR that ships the Server, rehearses against
a copy of production before merging:

```bash
bun run release:rehearse-migrations -- --ref <PR head SHA>
```

It restores a dump into a throwaway container on the mini with no network, runs the pending migrations
in one transaction, checks deferred constraints and rolls back. It never writes to `haus-postgres`. A
failure blocks the merge. Rehearse again when a merge brings more migrations.

## Agent runner container

`haus-runner` runs beside PostgreSQL in the Compose project `haus`, behind the `runner` profile. Each
deploy builds it from the release's source, starts it after the Server is healthy, and proves its
network deny from inside:

```bash
docker exec -u haus-runner haus-runner /app/apps/runner/container/prove-network-deny.sh
```

- The entrypoint blocks PostgreSQL and private networks except the one Server address, then drops
  root. It resolves that address once, so restart the container if it changes.
- The container reaches the Server through `host.lima.internal`. Docker's `host-gateway` names the VM
  on Colima, not the Mac.
- The 4 GB limit fits six live Claude processes and six Codex ones, so a spike kills the runner and
  not PostgreSQL. Tasks may hold four of the six, and a Captain never waits: past six it starts its
  own.
- A Codex process keeps the memory a turn grew it to, so one over 300 MB closes when its turn ends and
  reopens from disk. On a Mac, text work took 104 to 176 MB. Sixty 0.7 MB screenshots took 327 MB over
  WebSocket, 1.5 GB over the HTTP fallback, and 275 MB after reopening, which takes 55 ms. Linux was
  not measured.
- Eight Antigravity processes may run on top of those, six of them for Tasks. One took 226 to 250 MB on
  a Mac, about 90 MB of it program code that all of them share. Eight at 250 MB, six Codex at 300 MB
  and the runner's own 166 MB come to 3.97 GB. Linux was not measured.
- Six Claude processes on top of those do not fit. Before the runner opens a process with less than
  512 MB free, it closes the one that has been idle longest, whichever program it is, unless it is
  compacting. Cached files count as free. Nothing closes a busy one or makes a turn wait for memory:
  the most the container had ever used by 2026-12-26, before Gemini, was 1.7 GB, and eight Antigravity
  processes add about 2 GB to that.
- `haus_runner_data` holds every Agent's session. Losing it costs their context, not Haus history.
- If the start or the proof fails, the previous image comes back and the Server stays on the new
  release.
- Before migrations, the deploy drains the runner: new wakes queue, turns in progress get five
  minutes, and one still running is cut and continued by the new runner. Agents answer nothing from
  the drain until the new runner is up. `drain-runner.ts`, `stop_grace_period` and the workflow's
  `docker stop` share those limits, and `drain-limits.test.ts` fails when they disagree.
- A deploy that stops after the drain restarts the drained container. If that was already replaced, it
  rebuilds the previous image, which needs 1Password.

## Host services

Colima runs PostgreSQL and the runner, and a system LaunchDaemon restarts it
(`apps/server/operations/install-colima-boot`, undone by `rollback-colima-boot`). Keep that separate from a Haus
rollback. A full reboot with nobody logged in has not been tested.

The database has three roles: `haus_bootstrap` migrates, `haus_runtime` reads and writes rows, and
`haus_backup` reads.

## Backups

`apps/server/operations/backup-haus` writes a checked database dump and the runner volume to `backups/nightly/`,
keeping 14 nights and 4 weeks. It leaves out the Google logins Gemini uses, because each works like a
password. It does not cover `data/attachments`, which also holds Skool sessions,
and nothing leaves the mini.

Its nightly job, `com.haus.local-backup`, was not installed when checked on 2026-12-22. Look for a
recent folder in `backups/nightly/` before relying on it. To take and test one now, on the mini:

```bash
/Users/zknicker/srv/haus/current/operations/backup-haus
```

```bash
/Users/zknicker/srv/haus/current/operations/verify-haus-backup
```

`sudo …/operations/install-local-backup` installs the job (`--dry-run` first). A leftover
`backups/.lock` from a killed run blocks later ones.

### Restore

This replaces production data, so get explicit approval first. Stop the Computers and the Server:

```bash
backup=/Users/zknicker/srv/haus/backups/nightly/<stamp>
sudo launchctl bootout system/com.haus.server
docker exec haus-postgres dropdb -U haus_admin haus_production
docker exec haus-postgres createdb -U haus_admin -O haus_bootstrap haus_production
docker exec -i haus-postgres pg_restore -U haus_admin -d haus_production \
  --role haus_bootstrap --no-owner --exit-on-error <"$backup/haus.dump"
```

For the runner's sessions, stop the runner and unpack its archive:

```bash
docker run --rm --network none -v haus_runner_data:/data \
  -v "$backup":/backup:ro --entrypoint sh \
  "$(docker inspect --format '{{.Config.Image}}' haus-postgres)" \
  -c 'rm -rf /data/* && tar -xzf /backup/runner-data.tar.gz -C /data'
```

The archive holds no Google logins, so after this a person signs in again to each Gemini plan in
Settings → Models. Until then its Agents fail with that request.

Then start the Server and check `/healthz`:

```bash
sudo launchctl bootstrap system /Library/LaunchDaemons/com.haus.server.plist
```

## Rollback

A failed activation switches back to the previous release by itself. It does not restore
`config/server.env` or undo a migration, so check that the old Server can run on the new schema before
choosing `activate` by hand.

Capture logs first. Stop the database only with `docker compose -p haus down`, never `--volumes`, and
never roll back by deleting or overwriting data.

### A GPT Captain back to Pi

A Captain's first turn on Codex copies its conversation out of Pi and leaves the Pi store as it was,
with its old record in `session.before-codex.json`. The way back is by hand, and the Captain forgets
what it did on Codex. Take a backup, go back to a release whose runner runs GPT on Pi, stop the
runner, run this for each Captain, then start the runner again:

```bash
docker run --rm --network none -v haus_runner_data:/data --entrypoint sh \
  "$(docker inspect --format '{{.Config.Image}}' haus-postgres)" \
  -c 'cd /data/agents/<agent id> && cp -p session.before-codex.json session.json'
```

It works until the Captain's session is reset, because the record names the session it belongs to.
Changing the Captain's model resets it too.

To see what the move would carry, as counts only, run the new release's runner image on a copy of the
Agent's folder. Never point it at the volume: reading a Pi store writes to it.

```bash
docker run --rm --network none -v <copy of the agent folder>:/store --entrypoint bun \
  <runner image> src/pi/count-carried.ts /store
```
