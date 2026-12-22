---
name: release-haus
description: Prepare, merge, monitor, and hand off a Haus release across the Server, App, iOS, Computer, and Haus Agent targets. Use for release target decisions, append-only `releases.json` records, the single release PR, the post-merge `Release` workflow, production Server promotion, or release evidence.
---

# Haus release

One release is one new `releases.json` record, one PR and one `Release` run. **Merging the PR deploys
production** when `server` publishes. There is no second gate.

Read [releases](../../../docs/operations/releases.md) first, then the doc for each target you ship:
[Server](../../../docs/operations/haus-server-deploy.md),
[iOS](../../../docs/operations/ios-testflight.md).

**Who may merge.** The operator asking you to ship, perform or own a release covers creating and
merging its PR, including after rebases and in-scope fixes. So does an `APPROVED` review from someone
other than the author. Without either, stop at the open PR. Ask again only if the targets or versions
grow, a required check would be bypassed, or something outside the release must change.

Never put credentials in the record, PR, changelog or handoff.

## 1. Pick the targets

```sh
bun run release:collect-changelog-context
```

It compares each target with its own last release and marks inputs `changed`, `review` or `unchanged`.

- Publish what is ready. Leave the rest `null`; their changes show again next time.
- For every `review` file, read the diff and decide whether it affects each named target, with a
  reason. `agent` is anything that changes what an Agent is told or how it behaves.
- If you leave out a target that breaks against one that ships, say so in the PR. An iPhone build that
  cannot read a changed Server response is the usual case.
- If an old Computer path goes away, plan the
  [three releases](../../../docs/operations/releases.md#protocols).
- Then choose versions, and a new iOS build number.

Done when every changed or review file has a decision.

## 2. Write the record and changelog

1. Append one record to `releases.json`. Never edit an earlier one, even to correct an outcome.
2. Run `bun run release:sync-versions`.
3. Write the entry in `CHANGELOG.md` with
   [changelog writing](references/changelog-writing.md).
4. Run `bun run release:check`.

A release-only PR reuses the checks from the PRs it ships. Do not rerun product tests for it.

## 3. Open and merge the PR

If the Server ships, first:

- Rehearse its migrations. A failure blocks the merge. Rehearse again if `main` brings new ones.

  ```sh
  bun run release:rehearse-migrations -- --ref <PR head SHA>
  ```

- Check that the `production` Environment allows only `main` and has no reviewers. Stop if not.

  ```sh
  gh api repos/zknicker/haus/environments/production
  ```

The PR body lists each target's decision and reason, the rehearsal result, the rollback plan and
anything the operator must do afterwards. Re-read the head SHA and checks right before merging, and
never merge past a failing one.

## 4. Watch it land

Follow the `Release` run for the merge commit until every job ends. Check that each chosen target
published, and that the others were skipped.

- **Server**: published is not deployed. Wait for `Deploy Haus Server`, then confirm the migration
  result, public `/healthz` and the hosted App check. If it fails, use the
  [rollback](../../../docs/operations/haus-server-deploy.md#rollback) path and report it as failed.
- **iOS**: report the furthest proven state: `uploaded`, `processing`, `processed` (Apple's `VALID`),
  `distributed to internal testers` or `device-verified`. To check again, query it. Never rerun the
  upload, because each one uses up its build number:

  ```sh
  agent-varlock --tooling -- bun run ios:status <version> --build-number <number>
  ```

- **A failed job**: keep its logs and find the cause. Retry only where the docs say it is safe, never
  overwrite a published artifact, and never change targets once the run has started.

## 5. Hand off

Send one message, from evidence rather than the plan:

```text
Haus release vX.Y.Z 🚀

Status: <released | pending operator | failed>

Required updates: <target, version and action, or none>
Targets: Server <version/state>; App <version/state>; iOS <version/build/state>; Computer <version/state>; Haus Agent <version/state>
Production: <deployed and healthy | published, deployment pending | failed> at <full source SHA>
What changed: <one to three user-facing sentences>
Verification: <workflow, deployment and public-health evidence, and what is missing>
Database: <no migration | migration applied | pending or failed operation>
Next: <what the operator can test or must do first>
Links: <PR, Release run, artifacts, deploy run>
```

Missing tester or device evidence for iOS does not make a release `pending operator`: **Haus Internal**
gets processed builds automatically. Failed processing or a compliance warning does.
