---
summary: The Device page and computer use as a person sees them. The permissions warning and its setup Modal, Access (Shared, off meaning Private, and the Computer use switch), Repositories, Tools, Captains using the Device, Diagnostics, Stop Agent Input, and what a refused Captain is told.
read_when:
  - changing the Device page's sections, its ⋯ menu, or when its Software update row shows
  - changing Settings → Devices → (Device) → Access (Private or Shared), or what a Captain sees when a Device is Private
  - changing the Computer use switch
  - changing the macOS permissions section, its deep links, or its setup Modal
  - changing Stop Agent Input or what a person sees when a Captain is refused computer use
---

# Computer use

A Captain runs tools on its Machine and on any other Device its attacher made Shared. It can see
and operate the desktop of a macOS Device when the attacher turns computer use on there.
[Computer use](../../specs/computer-use.md) is the contract and the
[Computer use API](../api/computer-use.md) lists the procedures.

## The Device page

**Settings → Devices → (Device)** shows, in order:

1. A warning, "Computer use can't work on this Mac", with one **Fix** button, only while computer
   use is on and macOS is missing a permission it needs.
2. A Software update row, only while an update is available, running, failed, or required.
3. **macOS permissions**, only while computer use is on and a permission is missing or could not be
   checked.
4. **Access**.
5. **Repositories**, **Tools** (Chrome and 1Password), and **Captains using this device by
   default**.
6. **Diagnostics**, closed until opened.

Refresh status, Check for updates, and Remove device live in the `⋯` menu. Every row has at most
one control and stays quiet when healthy. A row that needs a look says why in plain text beside its
button, or with a status chip when it has none. Steps live in the Modal the button opens, never on
the page ([copy rules](../../.design/guidelines.md)).

## Access

Two switches, each with a fixed description. Refusals link here (`#access`).

- **Shared** lets every Captain on the Server run tools on this Mac, not only those whose Machine
  it is. Off, called Private, is the default. A Task runs only on its own Machine either way. Only
  the attacher turns it on; the attacher, Owners, and Admins turn it off, which cancels what a
  barred Captain is running there. A Captain on this Mac runs commands as this Mac's user, at the
  request of anyone who can message it.
- **Computer use** (Mac only) lets every agent that Access allows see the screen and use apps.
  Only the attacher turns it on; the attacher, Owners, and Admins turn it off.
- **Stop Agent Input.** While a Captain is driving the Device, Access says "Cove is using Studio"
  with **Stop**, which cancels the running command and tells the Captain a person stopped it.

A change shows at once and rolls back with a toast if the Server refuses it.

## macOS permissions

agent-desktop ships inside Haus Computer, on Apple Silicon Macs only. The section has one row per
missing permission: the one that lets Captains read and click apps (System & App Protection
Override on current macOS), and Screen & System Audio Recording for screenshots.

**Open Settings** opens that System Settings pane and a Modal with the steps for that macOS
version, including **Copy path** for Haus Computer's hidden folder. The steps happen on the Device
itself; the desktop App names the Device when you are on another one, and a Mac without a display
needs Screen Sharing first ([headless Devices](../operations/computer-use-headless-devices.md)). The
Modal ends with the permission's live state. The section rechecks whenever you return to the App.

## When a Captain is refused

The Captain gets a reason it can act on and asks once in the chat, with a link to Access: the
Device is Private, computer use is off, the Device is offline or not a Mac, a permission is
missing, or the Mac is locked or at the login window. The text names the attacher by @handle and
never names other Captains. A Captain refused again for the same reason is told it already asked
and to wait.
