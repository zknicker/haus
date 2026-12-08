---
summary: How a Computer connects Agents to an existing automation-enabled Chrome, why Haus never owns Chrome's lifecycle, and how Agents share one browser without stealing each other's tabs.
read_when:
  - changing Browser settings, discovery, or agent-browser forwarding
  - debugging shared browser access on a Computer
---

# Browser

Browser connects Agents to an automation-enabled Chrome already running on their Computer, set up
under Computer → Chrome → Configure. Agents share that browser's accounts and tabs. The selection
belongs to the Computer attachment, not to each Agent. The code lives in
`apps/computer/src/browser/`.

## Haus never owns Chrome's lifecycle

Haus never launches, restarts, terminates, or creates a profile for Chrome. Whoever started it owns
startup and recovery, and disconnecting only removes Agent access. That keeps a person's browser
and profile safe from anything Haus does, and it is why a fresh Computer needs external browser
setup first.

Discovery finds a running root Chrome or Chromium process with its own user-data directory and
`--remote-debugging-port=0`, on macOS or Linux. Ordinary personal profiles and helper processes
are not connectable, and nothing infers ownership from process names. Every command resolves the
CDP endpoint again from the profile's `DevToolsActivePort`, so the owner can restart Chrome on a
new port without reconnecting.

Settings store only `enabled` and the selected application and user-data paths. No profile data or
cookies are copied. Browser failure never blocks Computer startup.

## Agents share one browser safely

The `browser` tool forwards page commands to the host's `agent-browser` CLI with the selected
endpoint and an Agent-specific session, one FIFO per connection. A blocklist refuses connection
overrides, `--all`, and browser-wide lifecycle commands, and allows every page and interaction
command.

An Agent's first command on a connection opens its own labeled tab (`haus-<hash8>`) instead of
driving Chrome's active tab, so one Agent never hijacks another's page. Archiving a Task or
resetting an Agent closes its tab. A queued call whose connection changed is refused.

The App changes Browser settings through the Server, which authorizes Owners and Admins and relays
the request to the named Computer.
