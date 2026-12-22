---
summary: What each release target contains, the rules that order them, and the app icon and signing setup.
read_when:
  - preparing, publishing or monitoring a release, or retrying a failed target
  - changing the Computer or App protocol
  - changing an app icon, a signing step or the Xcode version
---

# Releases

The [release skill](../../.agents/skills/release-haus/SKILL.md) owns the procedure. This doc holds the
rules behind it.

## Targets

One release is one new `releases.json` entry, one PR and one `Release` workflow run. Merging the PR is
the only approval. `releases.json` decides every version: run `bun run release:sync-versions` and never
edit the copies.

| Target | Ships |
| --- | --- |
| `server` | Server, database, and the web App |
| `app` | The installed desktop shell |
| `ios` | The iPhone app |
| `computer` | Haus Computer and its embedded CLI |
| `agent` | Agent instructions and behavior. Has no artifact, so it always ships with Server and Computer |

A target that does not ship is `null`. Its changes stay pending and show again next time. If a target
fails, cut a new release for it: the ones that worked are tagged and will not rebuild.

## Protocols

- **Computer**: the Server accepts only its exact `packages/haus-api/computer-protocol.json`. Changing
  it ships Server and Computer together, and Computer publishes first. Frames parse strictly, so even
  a new field needs a bump. `scripts/wire-contracts.test.ts` fails when a frame changes.
- **App**: bump `appProtocolVersion` (TypeScript) and `HausAppProtocol.version` (Swift) together. The
  Server refuses clients that differ.
- **Removing an old Computer path** takes three releases: a Server that accepts both, the new Computer
  installed everywhere, then a Server without the old path. Roll back in the opposite order.

### iOS is temporarily non-blocking

A failed iPhone upload does not block the Server until the Capy epic ends. The release is tagged
`unshipped/ios/v<version>` for good, so ship iOS in a new release rather than rerunning the job.

To make it blocking again: add `upload_ios` back to `publish_server` in `release.yml` (its `needs`,
`if` and processed-build step) and `ios` to `assertSelectedJobResults` in
`scripts/release/verify-release.mjs`. Keep `unshipped-ios.mjs` while any such tag exists.

## Computer

- Updates never install by themselves. An Owner or Admin starts one. It waits up to ten minutes for
  running commands and never stops a turn.
- A Computer too old to update from the App needs `haus-computer upgrade` on the machine.
  `upgrade --rollback` restores the previous app and never touches `~/.haus`.
- The signing public key is compiled into installed Computers. To rotate it, first ship a release
  signed by the old key that trusts both.
- macOS permissions follow the bundle id, Developer ID and install path. Changing any of them makes
  every Mac grant Accessibility and Screen Recording again.
- Never smoke test a Computer under the production macOS account. `logout` stops the account's one
  `com.haus.computer` service, even with a temporary data root.

## Build machine

Release jobs run on the Mac mini, one at a time, with Xcode pinned by `DEVELOPER_DIR` in
`release.yml`. To upgrade, install the new Xcode beside the old one, accept its license and change the
pin. The signing scripts import Apple's intermediates from `scripts/release/apple-intermediates/`
because the mini's keychain has only the expired 2016 one.

## App icons

The `.icon` files in `assets/` are the source. Never flatten them or retouch a layer: they are rendered
from the in-app marks. After changing a mark:

1. `bun run icons:render-mesh`, plus `render-icon-mesh-pumpkin.ts` or `render-icon-mesh-christmas.ts`
   in `apps/website/scripts/` for the holiday icons.
2. `node scripts/build-macos-app-icon.mjs`, then copy `apps/website/electron/icons/AppIcon.icns` over
   `apps/computer/assets/AppIcon.icns`.
3. `bun run icons:render-favicon`.
4. `bun run ios:prepare-icon`, with the Xcode build named in the `assets/ios-icon` manifest.

Commit all of it together.
