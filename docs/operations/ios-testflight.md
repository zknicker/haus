---
summary: App Store Connect setup and the TestFlight contract for the Haus iPhone target, its two extensions, build numbers, CI signing, processing evidence, and the privacy manifest.
read_when:
  - preparing or promoting a Haus iOS target
  - signing, archiving, or uploading a Haus iOS build
  - changing the iOS bundle identifier, entitlements, extensions, version, build number, or App Store metadata
---

# iOS TestFlight

Haus iOS is `chat.haus.ios`, with two embedded extensions: `HausNotificationService`
(`chat.haus.ios.NotificationService`), which shows pushes as communication notifications with the
sender's avatar, and `HausWidgets` (`chat.haus.ios.Widgets`), the Decisions widget
([iPhone widgets](../../specs/ios-widgets.md)), which reads a snapshot from the App Group
`group.chat.haus.ios`. All three bundles share one version and build, set at the project level in
the checked-in XcodeGen project.

## One-time Apple setup

Before the first upload, an Account Holder, Admin, or App Manager must:

1. Accept pending App Store Connect agreements.
2. Register the App ID `chat.haus.ios` with Push Notifications ([iPhone push](ios-push.md)),
   Communication Notifications, and App Groups (`group.chat.haus.ios`).
3. Register `chat.haus.ios.NotificationService` with no capabilities, and
   `chat.haus.ios.Widgets` with App Groups and the same group.
4. Create or verify the **Haus Chat** app record (Apple ID `6810799017`, SKU `haus-ios`). The
   installed name is Haus; Apple gave the bare Haus store name to another app.
5. Create the App Store profiles **Haus CI App Store**, **Haus CI App Store NotificationService**,
   and **Haus CI App Store Widgets** for those three IDs with the Apple Distribution certificate.
   Saving any capability change invalidates an ID's profiles, so regenerate them after it.
6. Configure a team App Store Connect API key with Developer and Certificates, Identifiers &
   Profiles access. CI only reads profiles and uploads builds with it.
7. Add TestFlight beta details, and create the **Haus Internal** group with automatic distribution.

A public App Review submission also needs a privacy policy URL, an age rating, and screenshots.

## Version and build

`releases.json` decides the iOS version and build number, and `bun run release:sync-versions`
writes them into `project.yml` and the generated project. Every upload consumes its build number,
even one that fails processing, so a replacement always takes a new number in a new release.
TestFlight builds expire after 90 days.

## Publication

When a release selects `ios`, the `Upload iOS` job archives with the committed icon catalog
([app icons](releases.md#app-icons)), exports with the three profiles found by exact name, and
uploads with `altool`. Before upload, `scripts/release/ios-release-contract.mjs` checks that both
extensions are embedded and that the communication-notification and App Group entitlements survived
signing; a profile regenerated without a capability would otherwise drop it silently. The job then
reads Apple's processing state for up to five minutes and writes it to its summary. It never
invites testers, changes groups, or submits for review.

Until the Capy-direction epic lands, a failed upload does not block the Server
([iOS is temporarily non-blocking](releases.md#ios-is-temporarily-non-blocking)).

If the status probe was unavailable, never rerun the upload: its build number is spent. Retry only
`bun run ios:status <version> --build-number <number>` through the Tooling environment.

**Haus Internal** distributes processed builds on its own. `VALID` means Apple processed the build,
not that testers have it, and the API key cannot read group membership. Ask the operator to act
only on failed processing, an export-compliance warning, or a processed build that did not
distribute. A real-iPhone smoke (sign-in, send and receive, attachment, inline reply, opening a
Task, foreground recovery) is useful but never blocks a routine internal release.

## Privacy manifest

`apps/ios-swift/Sources/HausApp/PrivacyInfo.xcprivacy` declares no tracking, the required-reason
APIs the app binary uses (statically linked packages included), and the data the Server stores for
app functionality. Keep the App Store Connect privacy answers consistent with it. The two extensions
use no required-reason API and carry no manifest; check each binary with `nm -u` when it gains code.

## Credentials

Apple certificates, profiles, and `.p8` keys never enter the repository. CI downloads profiles from
Apple at release time, and the `Tooling` vault holds only the signing p12, its password, and the API
key.
