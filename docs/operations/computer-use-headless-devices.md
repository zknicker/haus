---
summary: Runbook for computer use on a Mac without a person at it, such as a Mac mini — Screen Sharing for the one-time permission grant, a display or HDMI dummy plug, auto-login, never sleeping, and what a locked screen does.
read_when:
  - setting up computer use on a Mac mini or another headless Mac
  - a Captain reports a locked screen, nobody logged in, or missing permissions on a remote Device
---

# Computer use on headless Devices

Computer use drives a real macOS login session. A Mac mini in a closet needs that session to
exist, be awake, and be unlocked.

For an Agent’s Chrome tab, the configured Chrome connection is enough. For the entire display,
the person who added the Mac can open **Settings → Devices → (the Mac) → Live view → Check setup**
from another device. Screen Relay builds on the selected Mac as the user running Haus Computer.
It needs Node.js 22 or later with npm, Homebrew and the Xcode Command Line Tools there. If the
install fails, run `npx --yes screen-relay@0.2.0 install` as that user to see the installer output.

1. **Turn on Screen Sharing.** System Settings → General → Sharing → Screen Sharing. macOS blocks
   synthetic clicks on permission switches, so the one-time grant needs a person, and Screen
   Sharing is how you reach the Mac's screen from elsewhere.
2. **Grant the permissions through Screen Sharing.** Use **View steps** in Live setup for the
   bundle path and the pane names for the selected Mac. On the Mac itself, in System Settings →
   Privacy & Security, allow Haus Computer for System & App Protection Override (27.3 and later) and
   Screen & System Audio Recording. Haus rechecks when you come back to the App, or press **Check
   again**.
3. **Fit a display or an HDMI dummy plug.** An Apple silicon Mac with nothing attached may have no
   display outside a Screen Sharing session, and screenshots then fail.
4. **Turn on automatic login** (System Settings → Users & Groups; it needs FileVault off). Haus
   Computer is a LaunchAgent and runs only while its user is logged in, so after a reboot without
   auto-login every command is refused "nobody is logged in".
5. **Never sleep.** System Settings → Energy: prevent automatic sleeping and turn off "Put hard
   disks to sleep". Haus keeps the display awake during full-screen Live and while an act command
   runs. It can wake a display on a running Mac. It can’t wake a sleeping Mac.
6. **Choose a lock policy.** macOS can report a dimmed display as locked even when it won’t
   ask for a password on wake. Haus wakes the display and checks the console again. If it stays
   locked, unlock it locally or through Screen Sharing. Fast user switching to another account
   also blocks access until you switch back.

Stop Agent Input on the Device page works from any machine, because Stop goes through the Server.

Two traps:

- Never use agent-desktop's `permissions --guide`. Its drag-to-add panel has nowhere to drop on macOS
  27.3's override list.
- agent-desktop 1.3.1 cannot release held input outside a session. A drag cancelled midway can leave
  the mouse button down until a real mouse event.
