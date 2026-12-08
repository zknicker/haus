---
summary: Haus release targets, the release ledger, target impact and baselines, the Computer protocol pairing, production Server promotion, release evidence, and how app icons are rebuilt.
read_when:
  - cutting, publishing, or monitoring a Haus release
  - deciding which Haus release targets changed
  - changing release records, target jobs, or production promotion
  - changing an App, iOS, Computer, or web icon
---

# Releases

The [Haus release skill](../../.agents/skills/release-haus/SKILL.md) runs the release: target
decisions, the record, the release PR, workflow monitoring, and the handoff. This page holds the
target and promotion contract.

## One release, five targets

A release is one appended `releases.json` record, one release PR, and one `Release` workflow run
after the PR merges. The record's `version` is the public Haus version. Its five targets are
`server`, `app`, `ios`, `computer`, and `agent`; a published target carries its own version and an
unchanged target is `null` and is skipped. `bun run release:check` validates the record.

`releases.json` is the only version decision. After completing the newest entry, run
`bun run release:sync-versions` to write the versions into each target's build metadata. Never
edit those files by hand; `release:check` and the workflow reject drift.

| Target | Publish when |
| --- | --- |
| `server` | Hosted API, persistence, Server or runner behavior, or the web App served by the Server changes |
| `app` | The Electron shell, preload bridge, native desktop behavior, or installed desktop artifact changes |
| `ios` | Native iPhone code, metadata, entitlements, dependencies, or assets change |
| `computer` | Computer invocations, lifecycle, human CLI, updater, protocol, or a required Computer dependency changes |
| `agent` | Haus-owned Agent instructions, actions, recipes, or harness behavior changes |

The web App is part of the Server artifact; `app` is the installed desktop artifact. Haus Agent has
its own version but no artifact: it is embedded in the Server and Computer, so publishing it
publishes both.

Publication writes a snapshot of the effective target versions to
`https://releases.haus.chat/haus/latest.json` and a versioned copy beside it. Check both public
endpoints with `bun run release:verify-snapshot -- --version X.Y.Z --source-revision <full sha>`;
it exits non-zero and names the endpoint when either does not match.

## Target impact

Start with `bun run release:collect-changelog-context`, before choosing versions. It compares each
target with its own last published source and marks inputs `changed` (direct), `review` (shared,
generated, or dependency), or `unchanged`. The same evidence feeds the changelog.

A release ships any subset of targets. Impact is evidence, not a floor: a changed target may wait.
A target left out keeps its baseline, so its changes show again next time. For every `review` file,
the release agent records whether it affects each named target, with a reason.

A target's baseline is the newest ledger entry that published it and has a tag:
`v<haus version>` (Finalize, when the whole release succeeds), `computer-v<computer version>`
(Publish Computer), or `release/<target>/v<haus version>` (Finalize, for each target whose own jobs
succeeded). If a target other than iOS fails, the release stays failed and publishes no product tag,
GitHub Release, or snapshot; the next release plans only the failed and newly changed targets. A tag
that already exists at the same source is reused; one at a different source fails.

## Prerequisites

The one enforced pairing is the Computer protocol. The Server accepts only a Computer that speaks
its exact protocol, so a change to `packages/haus-api/computer-protocol.json` ships Server and
Computer together, and the workflow publishes and verifies Computer before it promotes the Server.
`release:check` and the workflow reject a release that breaks this. The
[Computer release and update spec](../../specs/computer-release-and-update.md) owns the Computer
artifact, descriptor, updater, and rollback contract.

### iOS is temporarily non-blocking

Until the Capy-direction epic lands, iPhone does not gate releases. A failed or skipped
`Upload iOS` job does not block the Server, which may then speak an App protocol older iPhone builds
cannot use until a compatible TestFlight build ships.

When iOS was selected and its upload failed, Finalize warns, marks iOS `not shipped`, and pushes
`unshipped/ios/v<haus version>`. Target impact and the snapshot skip that release's iOS entry, so
the changes stay pending. The marker is permanent. To ship iOS later, cut a new release with a new
version and an unused build number; never rerun the old upload.

To make iOS blocking again: restore `upload_ios` to `publish_server`'s `needs` and `if:` and its
"Require processed iOS before Server publication" step, and return `ios` to
`assertSelectedJobResults` in `scripts/release/verify-release.mjs` with the unshipped recording
removed. Keep `scripts/release/unshipped-ios.mjs` while any `unshipped/ios/*` tag exists.

[iOS TestFlight](ios-testflight.md) owns App Store Connect setup, build numbers, processing, and
internal distribution.

## Production Server promotion

A push to `main` without a release record deploys nothing. A release that selects `server`
publishes the artifact, then calls `Deploy Haus Server` with the exact version and source through
the protected `production` Environment, and the Release workflow cannot finish until that deploy
succeeds. [Haus Server deployment](haus-server-deploy.md) owns verification, migrations,
activation, health, and rollback.

A release is production-ready only after the deploy succeeds and public health is healthy. A merged
PR, a published artifact, or a started deploy is not deployment evidence. Application rollback does
not reverse a migration. Urgent changes ship as a new patch release.

## Release evidence

The handoff distinguishes the planned target decision, the published artifact, the Server deploy and
database result, target smoke and public health, and anything failed, skipped, pending, or recovered.
Never put secrets in `releases.json`, release metadata, workflow inputs, the changelog, or the
handoff ([environment](environment.md)).

## App icons

Every icon is rendered from the product mark, so re-render instead of retouching a layer.

- **Desktop.** `assets/mac-icon.icon` is the Icon Composer source: Liquid Glass over a ghost-shaped
  render of the mark's color mesh, with the eyes on top. `bun run icons:render-mesh` rebuilds the
  mesh PNG (`apps/website/scripts/render-icon-mesh.ts`; tune the tile in its `ICON_PROFILE`), then
  `node scripts/build-macos-app-icon.mjs` recompiles the icon. The App release job needs the
  `xcode-27` image to compile Icon Composer 2.
- **Theme icons.** `assets/halloween-icon.icon` and `assets/christmas-icon.icon` render through
  `render-icon-mesh-pumpkin.ts` and `render-icon-mesh-christmas.ts`; rerun them after the ghost's
  mesh changes. The same build script writes `electron/icons/AppIcon-pumpkin.png` and
  `AppIcon-santa.png`, which the App swaps into its Dock. `release:check-desktop-artifacts` checks
  each packaged copy.
- **Computer.** Its release job runs on `macos-15`, which cannot compile Icon Composer 2, so after
  rebuilding, copy `apps/website/electron/icons/AppIcon.icns` over
  `apps/computer/assets/AppIcon.icns` and commit it.
- **Web.** `bun run icons:render-favicon` renders the favicon set in `apps/website/public/` and each
  theme icon set under `apps/website/public/app-icons/<icon>/`. Commit every set together.
- **iOS.** The compiled catalog in `assets/ios-icon` carries the ghost and the Halloween and
  Christmas alternates. When any `.icon` source changes, run `bun run ios:prepare-icon` under the
  Xcode build its manifest names and commit both. The Upload iOS job pins Xcode 27.1, validates the
  committed catalog, and archives without recompiling it.
