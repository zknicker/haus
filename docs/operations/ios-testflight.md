---
summary: App Store Connect setup and the durable TestFlight contract for the Haus iPhone target.
read_when:
  - preparing or promoting a Haus iOS target
  - signing, archiving, or uploading a Haus iOS build
  - changing the iOS bundle identifier, entitlements, version, build number, or App Store metadata
---

# iOS TestFlight

Haus iOS uses bundle identifier `chat.haus.ios`, independent SemVer, and a positive integer
build number that increases for every upload. The app embeds two extensions:
`HausNotificationService` (`chat.haus.ios.NotificationService`), which presents pushes as
communication notifications with the sender's avatar, and `HausWidgets`
(`chat.haus.ios.Widgets`), the Decisions widget ([iPhone widgets](../../specs/ios-widgets.md)),
which reads a snapshot the app writes to the App Group `group.chat.haus.ios`. All three bundles
share one version and build:
`MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` are project-level settings. The checked-in XcodeGen project is canonical. The
shared `assets/mac-icon.icon` Icon Composer source supplies the iPhone and App Store icon, and
`assets/halloween-icon.icon` and `assets/christmas-icon.icon` supply the `halloween-icon` and
`christmas-icon` alternate icons the Settings App icon picker switches to.

## One-time Apple setup

Before the first upload, an Account Holder, Admin, or App Manager must:

1. Accept pending App Store Connect agreements.
2. Register the explicit App ID `chat.haus.ios` and enable Push Notifications
   ([iPhone Push](ios-push.md)) and Communication Notifications. Saving a capability change
   invalidates the App ID's profiles;
   regenerate **Haus CI App Store** afterwards.
3. Register the explicit App ID `chat.haus.ios.NotificationService` (description "Haus
   NotificationService") with no capabilities.
4. Register the App Group `group.chat.haus.ios` (description "Haus"). Enable App Groups on
   `chat.haus.ios` and assign that group. Then register the explicit App ID
   `chat.haus.ios.Widgets` (description "Haus Widgets") with App Groups enabled and the same group
   assigned. The App Groups change invalidates the app's profiles, so regenerate
   **Haus CI App Store** afterwards.
5. Create or verify the **Haus Chat** app record (Apple ID `6810799017`) with that bundle ID and
   SKU `haus-ios`. The installed display name is Haus; Apple has already allocated the bare
   Haus store name to another application. Existing Haus installations require a fresh install.
6. Create the active App Store provisioning profiles **Haus CI App Store** for `chat.haus.ios`,
   **Haus CI App Store NotificationService** for `chat.haus.ios.NotificationService`, and
   **Haus CI App Store Widgets** for `chat.haus.ios.Widgets`, all with the Apple Distribution
   certificate. CI looks each up by exact name and bundle ID and fails the release when any is
   missing, expired, or ambiguous.
7. Configure a team App Store Connect API key with Developer access and Certificates, Identifiers &
   Profiles access. CI uses it to read the existing profiles and upload builds, never to create or
   mutate signing resources.
8. Add TestFlight beta details, including feedback contact, sign-in/review instructions, and what
   testers should exercise.
9. Create or verify the **Haus Internal** TestFlight group and its automatic distribution.

The App Store product page also needs a privacy policy URL and age rating before public App Review.
Internal TestFlight does not require screenshots; a public submission does.

## Version and build identity

The release record is the source of the published iOS marketing version and build number. `bun run
release:sync-versions` copies the latest published iOS identity into the `MARKETING_VERSION` and
`CURRENT_PROJECT_VERSION` defaults in `project.yml` and its generated Xcode project. The iOS target
job still passes the selected record's explicit values to `xcodebuild`, verifies the generated
project is current, and never uses a CI run number as the build number.

Every upload consumes its build number, including an upload that later fails processing or belongs
to a release that stops. A replacement upload uses a new number and a new append-only release
record or attempt according to the release record contract.

## Target publication and promotion

When `ios` is `publish`, the single `Release` workflow runs the iOS target job after the release PR
merges. The repository contains the compiled catalog in `assets/ios-icon`: the primary app icon,
the `halloween-icon` and `christmas-icon` alternates (compiled with `--alternate-app-icon`, so they
ship only inside `Assets.car` with no loose PNGs), and the `LaunchGhost` launch image from
`apps/ios-swift/Sources/HausApp/Launch.xcassets`. The archive excludes every catalog source and
installs this one `Assets.car`, so an image that is not in it never ships. Its manifest records each
icon source's digest, the launch catalog digest, the exact Xcode compiler build, and every output
checksum. Source and artifact drift fails the release tests. Regenerate it with `bun run
ios:prepare-icon` whenever any icon or the launch catalog changes.

The stable-Xcode job verifies that the catalog contains the authored light, dark, tinted, specular,
and 1024px renditions for every icon and the light and dark launch image, and that each
checksum-bound Icon Composer source keeps an active refractive
layer. Stable `assetutil` releases do not all expose preview refraction metadata with the same
schema, so the source/artifact binding carries that part of the proof. The job excludes the source
`.icon` from older `actool` and installs the committed catalog during the archive before signing.
The canonical Info.plist owns the matching icon metadata, including the `CFBundleAlternateIcons`
entry that `setAlternateIconName` requires, so Xcode's later plist processing cannot erase it; the
archive check fails when the primary or any alternate entry is missing. The artifact remains a compiled form of the canonical source, not a flattened fallback.

Until the Capy-direction epic lands, Server publication does not wait for the iPhone build, and a
failed upload does not block Server. See
[iOS is temporarily non-blocking](releases.md#ios-is-temporarily-non-blocking) for what Finalize
records and how to restore the gate.

The stable job signs, archives, and uploads the exact version/build pair. Automatic signing uses
Apple Development for the archive. CI then downloads the one active **Haus CI App Store**,
**Haus CI App Store NotificationService**, and **Haus CI App Store Widgets** profiles, exports the
archive with all three and Apple Distribution, and uploads the resulting IPA with Apple's
`altool`. Before upload it asserts the IPA embeds `PlugIns/HausNotificationService.appex` and
`PlugIns/HausWidgets.appex`, that the app is signed with
`com.apple.developer.usernotifications.communication`, and that the app and the widget extension
are signed with the App Group `group.chat.haus.ios` (`IOS_SIGNED_BUNDLES` in
`scripts/release/ios-release-contract.mjs`). A profile regenerated without a capability would
otherwise strip it silently: banners would fall back to the plain app icon, or the widget would
read no snapshot and ask the reader to sign in. This avoids cloud-signing mutation permissions and requires no local Mac or
TestFlight browser login. After upload, the job polls Apple's read-only build API for up to five
minutes and writes the exact observed processing state to its summary. The job does not invite
testers, change TestFlight groups, or submit the app for public App Review.

If the read-only status probe is temporarily unavailable after upload, do not rerun the upload job:
the build number is already consumed. Retry only `bun run ios:status <version> --build-number
<number>` through the approved Tooling environment and record the resulting evidence.

The **Haus Internal** group automatically distributes new processed builds. Routine internal
releases therefore require no per-build group assignment or **What to Test** edit. `VALID` proves
that Apple processed the uploaded build; it does not prove tester distribution, and the Developer
API key intentionally cannot mutate or inspect beta-group membership.

Manual operator action is exceptional. Request it only when Apple reports failed processing or an
export-compliance warning, or when a processed build is observed not to auto-distribute. A real
iPhone smoke of sign-in, Server discovery, Chat send and realtime receive, photo attachment, inline
reply, opening a Task, and foreground recovery is useful release verification, but absence of that optional proof
does not turn a routine internal release into an operator blocker.

TestFlight builds expire after 90 days. Never reuse a build number.

## Privacy manifest

`apps/ios-swift/Sources/HausApp/PrivacyInfo.xcprivacy` ships at the app bundle root. It declares no
tracking and the required-reason APIs the app binary uses, including statically linked packages:
`UserDefaults` (CA92.1), file timestamps of the attachment cache inside the app container (C617.1),
and system uptime for in-app timers (35F9.1). Its collected data types cover what the Haus Server
stores for app functionality: messages, photos, other attachments, name, email address, and user
ID. Keep the App Store Connect privacy answers consistent with it. The Notification Service and
Widgets extensions reference no required-reason API and carry no manifest: the widget snapshot
is plain files in the App Group, not `UserDefaults`. Re-check each extension's binary with
`nm -u` when it gains code. Native OAuth uses Apple's AuthenticationServices and does not add an
external authentication SDK or its telemetry.

## Credentials

Keep Apple credentials, certificates, provisioning profiles, and App Store Connect `.p8` keys out
of the repository. The profiles remain in Apple and CI downloads their current bytes at release time;
1Password Tooling holds only the signing p12/password and API key material. Use the approved release
environment for the target job; a local operator may be required for account setup or an explicitly
manual Apple action. Do not place any credential in release metadata, changelog text, or the handoff.
