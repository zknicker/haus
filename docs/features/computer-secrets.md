---
summary: Computer Secrets. The Server Owner connects one 1Password vault per Computer from the desktop App, and every Agent on that Computer reads it through `haus-secrets`. Connect, Refresh items, status, Agent use, and Disconnect.
read_when:
  - changing the Device page's 1Password row, Connect 1Password, Refresh items, or Disconnect
  - changing the desktop `op` bridge (`apps/website/electron/onepassword*.cjs`)
  - changing how a 1Password token or item list travels from the App to a Computer, or where a Computer stores it
  - changing `haus-secrets`, its Varlock schema, the pinned secrets runtime, or the Agent PATH
---

# Computer Secrets

One 1Password vault is shared by every Agent on one Computer. Only the Server Owner manages it,
from the 1Password row in **Settings → Devices → (Device) → Tools** in Haus for Mac. The web App
shows the status but cannot connect or refresh, because those steps need the local 1Password CLI.

## Connect 1Password

The desktop App runs the local `op` CLI through 1Password's desktop integration, so each call is
approved in 1Password (Touch ID). You pick a vault; personal and shared vaults that service accounts
cannot hold are not offered. The App lists the vault's items first, then creates a read-only service
account named for the Computer, so a failed listing leaves nothing to revoke. Item values never
leave 1Password on this path; only names, ids, and field names do.

The Server checks that the caller is the Owner and relays the token to the Computer once. It holds
the token only in memory for that relay, never in PostgreSQL, traces, or logs.

The Computer needs no `op` CLI. It installs the pinned secrets runtime (Varlock and its 1Password
plugin, from `apps/computer/assets/secrets-runtime/`), stores the token in the login macOS
Keychain, and writes a schema that references items by vault and item id, so renaming an item
cannot break a reference. If the install fails, nothing is stored and Connect reports the error.

## Status

The Computer reports whether it is connected, the vault, the item names, and any issue that blocks
Agent use. Settings reads that report, so it stays visible while the Computer is offline.

- **Runtime missing.** **Refresh items** reinstalls it.
- **Keychain locked.** The login Keychain locks itself after an idle timeout, and a headless
  Computer cannot unlock it. Someone must log in on the Computer. The issue clears on the next
  report after unlock.

## Refresh items

A new or renamed vault item needs **Refresh items** in the row's **⋯** menu (desktop App, Computer
online). The token and service account stay the same.

## Agent use

`haus-secrets` is on every Agent's PATH, and the `secrets` Manual topic teaches it.
`haus-secrets --list` prints one name per useful field, such as `STRIPE_API_KEY`.
`haus-secrets -- <command>` injects the values into that one command and redacts piped output.
When the token cannot be read, it exits 78 with one line saying whether 1Password is not connected
or the Keychain is locked.

Agents run as the same OS user without isolation, so this reduces leaks. It is not a security
boundary.

## Disconnect

**Disconnect 1Password** confirms first, then deletes the Keychain item and the secrets folder.
1Password's CLI cannot delete a service account, so the confirmation and the toast name the
account to delete on 1password.com under Developer → Service Accounts.
