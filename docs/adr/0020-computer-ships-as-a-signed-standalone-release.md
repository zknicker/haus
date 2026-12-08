---
status: accepted
summary: Haus Computer ships as an independently versioned, signed and notarized macOS app bundle, verified by an Ed25519-signed descriptor, swapped atomically with one previous version kept for rollback, and published before any Server release that needs its protocol.
read_when:
  - changing Computer packaging, installation, updates, rollback, or release publishing
  - changing Computer update UI or bootstrap progress
  - cutting a release that changes Computer or the Computer protocol
---

# ADR 0020: Computer Ships as a Signed Standalone Release

## Context

The first Computer design shipped an npm tarball, which put a second runtime and a package
manager on the most important recovery path. Raft's proven path is a signed standalone
executable, an atomic swap, and one previous executable for recovery. macOS also charges
Accessibility and Screen Recording to the responsible process, and a bare executable has no name
or icon in System Settings.

## Decision

Haus Computer ships as `Haus Computer.app` (`chat.haus.computer`) for Apple Silicon macOS:
compiled, Developer ID signed, notarized, stapled, and distributed as a zip from Haus's public
release storage. It installs at `~/.local/share/haus-computer/`, and `~/.local/bin/haus-computer`
is a symlink to it. npm and Homebrew do not own it.

- Each release is verified by SHA-256 and an Ed25519-signed descriptor. The public trust anchor
  is compiled into the executable.
- The updater swaps whole bundles atomically and keeps exactly one previous verified bundle for
  `haus-computer upgrade --rollback`. The data root is never snapshotted or rolled back.
- Computer has its own SemVer and `computer-vX.Y.Z` tags. A Computer release that a Server
  protocol needs is published and publicly verified before that Server release.
- Publishing is a local macOS command. It uploads immutable versioned objects, then promotes one
  `latest.json` pointer.
- The App shows the update with real byte progress, explicit verify, drain, and install phases,
  and indeterminate progress through restart and reconnect.

[Haus Computer release and update](../../specs/computer-release-and-update.md) is the contract.

## Consequences

- Install and recovery need no npm, Homebrew, Bun, or key in the environment.
- The release environment protects Apple, Ed25519, storage, and GitHub credentials.
- Rotating the Ed25519 key needs a transition release that trusts both keys.
- There are no release channels, pins, automatic startup updates, arbitrary downgrades, or remote
  rollback.
