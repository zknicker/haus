---
summary: Server Owners connect 1Password vaults to a Computer and enable command-line secrets, browser autofill, or both for each vault.
read_when:
  - changing Devices → Tools, vault access, Refresh items, or Disconnect vault
  - changing the desktop op bridge or how a 1Password token or item list travels to a Computer
  - changing haus-secrets, the Varlock schema, browser logins, autofill, or the Agent PATH
---

# Computer Secrets

In Haus for Mac, the Server Owner opens **Settings → Devices → (device) → Tools → 1Password**.
**Connect** adds the first vault. **Add vault** adds another. Choose one or both uses for each
vault. The vault menu offers **Edit access**, **Refresh items**, and **Disconnect vault**.
The device must be online to change access. The web App shows the last reported state and
lets the Owner disconnect a vault. Connecting and refreshing require the desktop App.

Every Agent with access to the Computer shares these capabilities. Each service account can
read its entire vault. The switches control how Haus uses that grant. Agents run under the same
macOS user, can run arbitrary commands, and share the Chrome profile. They can potentially read
Keychain items and filled fields. Use dedicated vaults and accounts appropriate for all Agents on
that Computer. A read-only vault grant still lets the Agent act with the website account's rights.

## Connect and edit

The App runs the local 1Password CLI through its desktop integration. The person approves the
requests in 1Password. The picker shows eligible vaults in the first signed-in account and hides
already connected vaults. Personal, Private, Employee, the default Shared vault and names with
`:` or `,` are excluded. A Computer can connect up to 20 vaults.

For command-line access the desktop process lists items before it creates a grant. For browser
access alone it skips that step. It creates a uniquely named service account with `read_items`
on the selected vault. The renderer passes its token directly to `computerSecrets.connect`
through the vanilla tRPC client, outside the mutation cache. Server verifies ownership
and Computer membership and relays the token once in memory. Server never persists the token.

The Computer installs the pinned Node runtime in its attachment's `secrets/` directory using
the embedded manifest and frozen lockfile in `apps/computer/assets/secrets-runtime/`.
It needs Node.js 22+ and corepack on PATH. A fingerprint avoids redundant installs.
The Computer stores each token in the login Keychain under `haus.computer.1password`.
A previously connected vault keeps its original Server key and starts with command-line access
only. New keys include the vault id. The generated wrapper, schema and state switch together
via `current`. None contains a credential value.

`computerSecrets.refreshItems` targets one vault id. Editing access uses that operation with the
chosen uses. The existing service account stays in place. The Computer reports
`inventory.onePassword.vaults` with names, uses, command field names, timestamps and issues.
A missing runtime calls for Refresh items. A locked Keychain requires a person to unlock it on
the Mac. Computer protocol 54 adds the new inventory and targeted operations. Stored older
reports remain readable until replaced. Connect and refresh allow 120 seconds, disconnect 30.

## Command-line secrets

The desktop App lists up to 200 API Credential, Password and Login items per command-enabled
vault. It collects secondary STRING and CONCEALED field ids and labels except notes and the
primary field (20 per item, 800 overall). A failed secondary lookup leaves the primary field.
The Computer creates up to 200 bindings per vault, primary fields first. The title names
the primary field and a suffix names each secondary field. If two vaults supply the same
environment name, the change fails and the Owner can rename one item.

`haus-secrets --list` prints names only. `haus-secrets -- <command>` reads the command vaults'
tokens from Keychain, starts Varlock with an internal token for each vault and injects every
configured command field into the command and its children. Varlock uses the SDK with desktop
authentication disabled. Piped output is masked. Masking reduces accidental disclosure and
cannot prevent deliberate extraction. Browser-only vaults contribute no tokens or bindings.
Refresh items after adding or renaming command items.

## Browser autofill

The [browser tool](../internals/browser.md) reads current Login metadata directly through the
1Password SDK on each lookup. Add the exact HTTPS sign-in address to the Login item. A website
change takes effect on the next lookup without refreshing command fields. Only the selected
item is fetched for autofill. Credentials pass through a private process pipe and Chrome DevTools,
outside command arguments, tool receipts and the App cache. A website can see filled values.

## Disconnect

Disconnect vault removes that vault's Keychain token and rebuilds access for the remaining
vaults. The last disconnect removes the runtime directory. Delete the named service account
on 1password.com under Developer → Service Accounts to revoke its token. If a new grant fails
to connect, check the device and delete the unused grant. Existing Chrome sessions survive
disconnection. Sign out or revoke sessions at the website to end them.
