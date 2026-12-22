---
summary: Apple setup, version rules and upload behavior for the iPhone app, including push keys and provisioning profiles.
read_when:
  - shipping or retrying an iOS build
  - changing iPhone capabilities, entitlements, bundle ids, icons or the privacy manifest
  - enabling, rotating or debugging iPhone push
---

# iOS TestFlight

The app is `chat.haus.ios`, with extensions `chat.haus.ios.NotificationService` (sender avatars on
pushes) and `chat.haus.ios.Widgets` (Decisions, through the App Group `group.chat.haus.ios`). The App
Store listing is **Haus Chat**, Apple ID `6810799017`.

## Builds

- Every upload uses up its build number, even a failed one. Never reuse one.
- `releases.json` owns the version and build. `bun run release:sync-versions` copies them into the
  project.
- If the status check fails after an upload, do not rerun the upload. Run
  `bun run ios:status <version> --build-number <number>`.
- `VALID` means Apple processed the build, not that testers have it. The **Haus Internal** group gets
  new builds automatically. Builds expire after 90 days.
- A failed upload does not block the Server. See
  [iOS is temporarily non-blocking](releases.md#ios-is-temporarily-non-blocking).

## Profiles and capabilities

CI signs with three App Store profiles, found by exact name: **Haus CI App Store**, **Haus CI App
Store NotificationService** and **Haus CI App Store Widgets**. It only downloads them, and fails when
one is missing, expired or ambiguous.

Changing a capability invalidates that App ID's profiles, so regenerate them. The app needs Push,
Communication Notifications and App Groups. Widgets needs App Groups. NotificationService needs none.
The job checks the signed entitlements, because a profile without one drops it silently: banners lose
their avatar, or the widget asks for sign-in.

## Icons

`assets/ios-icon` is a compiled catalog of every app icon and the launch image. After changing any of
them, run `bun run ios:prepare-icon` with the Xcode build named in its manifest and commit both. An
image that is not in the catalog never ships.

## Push

One APNs key serves development and production. It is in 1Password as `Apple Push - Haus` in both the
`Development` and `Production` vaults, with fields `key_id` and `private_key` (the whole `.p8`).

- To rotate: create a new key, update both items, redeploy, then revoke the old one.
- Startup logs `iPhone push enabled` or `disabled`. `InvalidProviderToken` turns push off until a
  restart: the key or team id is wrong.
- A push waits four seconds and is skipped if you read the message elsewhere. Each is sent once, and
  a refusal lands in `push_devices.last_error`.
- Debug builds register as `sandbox`; TestFlight builds as `production`.

## Privacy

Keep `PrivacyInfo.xcprivacy` and the App Store Connect answers in step. The extensions carry no
manifest because they use no API that needs one. Check with `nm -u` when they gain code. A public App
Store release also needs a privacy policy URL, an age rating and screenshots.
