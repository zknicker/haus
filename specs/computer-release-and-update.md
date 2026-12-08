---
summary: Haus Computer release and update contract. The signed app artifact and descriptor, publisher guarantees and release ordering, installation, the in-App update flow and its phases, restart and drain rules, protocol compatibility, and local recovery and rollback.
read_when:
  - changing the Computer release publisher, descriptor, installer, or signing
  - changing the Computer updater, update phases, restart, or rollback
  - changing computerProtocolVersion or how Server and Computer payloads evolve
---

# Haus Computer release and update

## Product contract

- Haus Computer is versioned separately (SemVer, annotated `computer-vX.Y.Z` tags) with one
  production stream. No alpha channels, version pins, automatic startup updates, or downgrade
  picker.
- Every Haus release decides Server, App, iOS, and Computer targets explicitly
  ([releases](../docs/operations/releases.md)).
- Release ordering: a compatible Computer is published and publicly verified before a Server
  release that requires its protocol. A Server protocol-floor increase cannot be promoted until the
  signed production descriptor reports a compatible protocol
  (`scripts/release/check-computer-prerequisite.mjs`).
- The artifact is `Haus Computer.app`, Apple Silicon only, zipped. It is an app bundle so macOS
  charges Accessibility and Screen Recording to a named app
  ([computer use](computer-use.md#macos-permissions)). It is Developer-ID signed with hardened
  runtime, notarized, stapled, and installed at `~/.local/share/haus-computer/Haus Computer.app`
  with `~/.local/bin/haus-computer` a symlink to its executable.
- Non-production builds use `chat.haus.computer.dev`, so they never hold or replace the release
  grant.
- The executable embeds the managed `haus` CLI and the Ed25519 descriptor public key. Install needs
  no npm, Homebrew, or Bun.
- `~/.haus` is the stable data root and is never part of an install, update, rollback, or artifact.

## Release descriptor

`https://releases.haus.chat/computer/latest.json` is the single production pointer: a `release`
object (`artifactUrl`, `protocolVersion`, `sha256`, `sourceRevision`, `version`) and an Ed25519
`signature` over its compact JSON in key order.

- Consumers reject unknown or malformed values, bad signatures, digest mismatches, unsupported
  platforms, and non-newer versions.
- Key rotation needs a transition release signed by the old key that trusts both keys.

## Publishing

The `computer` job in the `Release` workflow publishes
(`scripts/release/computer-release-publication.mjs`). Guarantees:

- It builds only from an exact clean commit, never a branch name or mutable ref, and requires an
  unused tag and a newer version.
- It verifies signature, bundle id, notarization, Gatekeeper, version, protocol, and source
  revision on the built artifact, uploads immutable versioned objects, and verifies them again
  through their public URLs.
- `latest.json` is published atomically only after every immutable object is verified. A failure
  before that leaves production unchanged.
- After promotion it pushes the tag and GitHub Release. The publisher is resumable: a candidate the
  production descriptor already names exactly skips to ensuring the tag and Release.

## Installation

```sh
curl -fsSL https://releases.haus.chat/computer/install.sh | sh
$HOME/.local/bin/haus-computer setup /<server-slug>
```

- The installer verifies the descriptor digest and the app's bundle id, Developer ID, and Team ID
  before running it, keeps the replaced app as `Haus Computer.app.prev`, and loads the resident
  service. It still accepts an optional `/<server-slug>` for older App builds.
- Setup reuses or refreshes the machine login, opens the device URL and always prints it with its
  code, keeps polling through approval, and attaches with a persisted idempotency key.
- Reinstalling never deletes or adopts `~/.haus`.
- The resident service is the LaunchAgent `com.haus.computer`. Its program is the app executable,
  never the symlink. CLI commands (`setup`, `start`, `restart`) load or kickstart it and never
  spawn attachment daemons themselves, so macOS charges permissions to the app.
- When the Server reports `computer_machine_unlinked`, the Computer parks the attachment instead
  of retrying. A later setup archives only the obsolete `attachment.json` and re-enters approval.

## App update flow

An Owner or Admin chooses Check or Update in Computer settings. The browser talks only to the
Server; the Server fetches the descriptor and sends the signed update command over the bootstrap
connection; the Computer verifies every field, signature, and digest itself. The Server requires a
live attachment before accepting a check or update.

Phases are `computer-update.ts` (`requested`, `downloading`, `verifying`, `waiting-for-agents`,
`installing`, `restarting`, `complete`, `failed`). Rules:

- Every attachment observes the shared resident's update state. Other Servers never learn the
  initiating Server, user, or slug.
- Turns continue through download and verification. New turns wait during the drain. Active turns
  are never killed by a hidden timeout.
- Download progress is determinate from real byte counts and never invents percentages; without a
  total it is indeterminate.
- Restart stays visibly active through the expected disconnect.
- An update offline two minutes after its last progress shows its outcome as unconfirmed.
  Reconnect supplies the real result; the App never infers failure.
- `failed` names the stage and shows the local recovery command.
- The initiating App enters `requested` optimistically.

### Restart

- Once a daemon begins the restart drain, shutdown is terminal. The new executable is already
  installed, so a drain or restart error is a shutdown failure, not an update failure; the record
  stays `restarting`.
- A daemon inside the launchd job restarts it with `launchctl kickstart -k`. It must never
  `bootout` its own job, because launchd reaps the group and leaves the service unloaded. CLI
  `upgrade`, rollback, and `install` run outside the job and reload with `bootout` plus
  `bootstrap`.
- The first process up after restart settles `restarting`: `complete` on the target version,
  otherwise `failed` naming the version that came up.
- Shutdown drains accepted writers, then saves parked sessions, each with its own deadline. The
  controller never force-kills a daemon to meet a deadline.

## Compatibility

An incompatible ordinary protocol connects in `update-required` mode: delivery and execution pause,
update control and progress stay available.

`computerProtocolVersion` gates the bootstrap handshake, not every payload shape. A field added to
an existing payload never bumps the protocol and never waits for a Computer release, because
Computers do not auto-upgrade. Receivers tolerate unknown keys. Only a change the old shape cannot
represent (a renamed or removed required field) bumps the protocol.

## Local recovery and rollback

```sh
haus-computer upgrade
haus-computer upgrade --rollback
```

- `upgrade` downloads, verifies digest and app identity, stages beside the installed app, and swaps
  bundles. A failed swap restores the prior app. Exactly one previous verified app is kept as
  `.prev`.
- The app path, bundle id, and Developer ID requirement never change, so the LaunchAgent, symlink,
  and macOS grants survive updates and rollbacks.
- Rollback swaps the two bundles and restarts the service. It restores only code, never the data
  root.
- There is no remote rollback, version browser, or automatic health-based version change.
