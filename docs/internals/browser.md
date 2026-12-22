---
summary: Connection-only Chrome discovery and Browser host-tool execution.
read_when:
  - changing Browser settings, discovery, or agent-browser forwarding
  - debugging shared browser access on a Computer
---
# Browser

Browser connects Agents to an existing automation-enabled Chrome on their Computer.
The entry point is Computer → Chrome → Configure. Select a discovered browser and
connect; the modal shows its installation path, version, profile directory, and
availability. Refresh reruns discovery. Agents share that browser's accounts and
tabs. Browser selection belongs to the Computer attachment, not each Agent.

Haus never launches, restarts, terminates, or creates a profile for Chrome. The
external owner is responsible for startup and recovery. Disconnecting Haus only
removes Agent access through the Browser tool; Chrome and its profile remain
untouched. A fresh Computer requires external browser setup before connecting.

## Discovery and identity

Computer detects Chrome Stable in `/Applications` and the user's `Applications`
directory. On Linux it detects Chrome and Chromium ELF binaries (`/opt/google/chrome/chrome`
and `google-chrome-stable`, `google-chrome`, `chromium`, or `chromium-browser` on `PATH`,
symlinks resolved, wrapper scripts skipped) and matches processes by their resolved
executable; the browser must still be started externally, for example headless Chromium in
a cloud session. It discovers root Chrome processes with a dedicated user-data directory
and `--remote-debugging-port=0`. Ordinary personal Chrome profiles and helper
processes are not connectable. Old Haus-managed profile directories are excluded
from discovery, including other Server attachments' profiles.

Browser labels come from the discovered profile directory name. The menu includes
full profile and installation paths to distinguish profiles with the same name.
Discovery does not infer lifecycle ownership from process names or directory
conventions. The browser must already be running; its installation alone is
insufficient.

Computer validates the loopback CDP endpoint against the profile's
`DevToolsActivePort` target identity. Every command resolves the endpoint afresh,
so the external owner can recover Chrome with a new port. Unavailable connections
remain saved and can always be disconnected. Connecting or changing selection
requires a freshly discovered, available browser.

## Ownership and execution

The implementation lives under `apps/computer/src/browser/`. Server authorizes
Owner/Admin settings requests and relays them to the explicit Computer target;
the App never connects directly to a Computer. The Browser protocol exposes only
get and save operations. Browser failure does not block Computer startup.

The top-level `browser` tool forwards page commands to a host-installed `agent-browser` CLI with
the selected CDP endpoint and an Agent-specific session. Commands use one FIFO per connection.
A safety blocklist rejects connection overrides (`--cdp`, `--profile`, `--session`, etc.), `--all`,
and browser-wide lifecycle subcommands (`close`, `connect`, `daemon`, `mcp`, `install`, etc.) while
allowing all page and interaction commands (`open`, `snapshot`, `read`, `click`, `keyboard`,
`mouse`, `focus`, `upload`, `download`, `drag`, `batch`, `tab`, etc.).

On an Agent's first mutating/reading command against a connection, Computer automatically isolates
it onto its own labeled tab (`haus-<hash8>`): a cold `open <url>` runs as
`tab new --label haus-<hash8> <url>`, and any other cold command opens a labeled tab first so
it starts on a fresh page. Each subsequent page command checks the live tab list inside the
connection queue. If another tab is active, Computer selects the Agent's last selected label.
Reselecting an already active tab would discard element references. If focus has drifted,
commands using an element reference require a fresh snapshot first. Missing labels stop the
command until the Agent opens a new tab or selects another owned tab. Switch and close accept
only owned labels or their current IDs. Run tab commands outside batches. Archiving a Task or
resetting an Agent closes its owned tabs best-effort. The tool resolves the current connection each time and rejects queued
calls whose connection has changed.

## Saved logins

Computer handles two browser operations locally. They run outside batches. `["logins","shop.example"]`
lists matching Login titles for a hostname or HTTPS URL without opening a tab. `["logins"]` uses the
Agent's selected tab. Both consult only [vaults with browser autofill](../features/computer-secrets.md).
The Computer matches exact HTTPS origins, including the effective port. Paths and queries do not
affect the match. Never-fill websites are excluded. Add each sign-in host explicitly in 1Password.

`["autofill"]` fills the sole matching account. With several accounts, choose a title with
`["autofill","Work"]`. Duplicate titles require distinct names in 1Password. The Computer checks
the resolved item's website again, checks that the selected tab still belongs to the Agent, then
marks its document with a random temporary attribute to locate it among Chrome page targets.
An isolated Chrome execution context checks the document and origin when filling visible
top-level fields. The command supports username, password and password confirmation steps,
leaves submission to the Agent and stops on ambiguous fields or cross-origin form actions.
Embedded frames, passkeys and MFA challenges may require a person. The checked origin and
separate tab labels do not isolate Agents from one another on a shared Mac.

## Saved settings

Settings persist `enabled`, a nullable `connection` containing `applicationPath`
and `userDataDir`, and `updatedAt`. No browser profile or cookies are copied.

Previously saved external connections retain their selection. Older Haus-managed
settings become disabled with no selection, requiring the operator to select an
externally managed browser. Migration never starts or stops Chrome and never moves
or deletes existing profile data.
