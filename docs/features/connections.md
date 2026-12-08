---
summary: Settings → Connections as a person sees it. Adding remote MCP accounts from presets or a custom address, sign-in, a connection's page, which Projects use each connection, Agent connection admins, and what disconnect and remove do. GitHub is a built-in connection on Settings → GitHub.
read_when:
  - changing Settings → Connections or a connection's page
  - adding an MCP preset
  - changing connect, reconnect, disconnect, or remove, or a Project's connections
  - changing Agent connection admins
  - changing GitHub sign-in, organizations, or what removing a GitHub connection does
---

# Connections

Settings → Connections manages remote MCP accounts for the Server, following Raft's flow: add a
remote endpoint, pick no auth, headers, or OAuth, sign in in a browser window, then see the account
and its tools. There is no local or stdio transport. Product copy says "connection"; "MCP" shows
only where the custom form asks for a server address. The contract lives in
[MCP connections](../../specs/mcp.md) and the [Connections API](../api/connections.md).

## Add a connection

The page lists **Connected** accounts. **Explore connections** opens the presets not yet added and
**Add custom connection**.

- Presets carry endpoint and sign-in defaults and are otherwise ordinary connections
  (`apps/server/src/server-mcp/presets.ts`). A preset leaves Explore once added, even while
  disconnected. **Add another account** on its page adds a second.
- A sign-in preset opens the provider's sign-in at once and shows **Sign in required** if it fails.
  Token presets, such as X and Factory, open a token form instead.
- Skool signs in through an isolated browser tab in the desktop App, so the web App shows a
  desktop-required notice. After setup the connection works without the desktop App.
- A custom address that resolves to a private or local network is refused.
- Adding a connection never grants Agents access.

## A connection's page

`settings/connections/<connectionId>` leads with the server's mark, name, and description, and a
**Sign in** or **Add credentials** button while it needs one. Below come **Connected Account** (Sign
in again, Replace credentials, Disconnect account), **In Chat** for a connection that adds chat
chips ([Rich references](rich-references.md#connection-chips)), **Project access**, **Tools**, and
for a custom connection its address. The Server stores each connection's icon when it is added or
refreshed, so the page never waits on a third-party site.

## Which Projects use it

Connections belong to Projects, as in Capy. A Project's settings and a connection's page show the
same switches from both sides. Turning one on gives every agent in that Project, its Captains and
every Task, all the connection's tools, including tools the service adds later. An Owner or Admin
flips the switches; a Member sees them disabled. Changes reach each agent on its next tool call
without resetting its session. A Project's connections are its agents' only MCP access; an MCP
server an Agent writes into its own config is ignored.

An Owner or Admin can make an Agent a **connection admin** with **Manage connections** on its
Permissions page. That Agent can grant and revoke Project access with `haus connection`, and
nothing else: it cannot add, sign in to, disconnect, or remove a connection, or make another Agent
an admin. Each change it makes is logged
([Agent connection admins](../api/connections.md#agent-connection-admins)).

## Sign-in lifecycle

- **Disconnect account** clears credentials, tools, and grants and keeps the entry. **Remove from
  Haus** deletes the entry and its credentials. Both name the Projects that lose access first, and
  they are the only actions that remove Agent access.
- Signing in again keeps every grant, and the connection keeps working on its old account until the
  new sign-in completes. Grants follow the connection, not the upstream account.
- When a provider rejects the saved sign-in, Haus marks the connection **Sign in required**. Its
  grants stay stored but give no tools until someone signs in. A momentary outage changes nothing.

## GitHub

GitHub is the one built-in connection
([ADR 0045](../adr/0045-github-is-a-built-in-connection.md)). It lives on Settings → GitHub, not on
this page ([ADR 0064](../adr/0064-repos-are-added-by-name-and-cloned-when-needed.md)).

- **Connect** signs in through the Haus GitHub App, and the Server keeps the token fresh.
- **Add organization** binds an installation of the App on an organization or personal account
  that the signed-in user owns. An installation belongs to one Haus Server. Each organization lists
  its repos with **Add repository**, **Manage access on GitHub**, and **Unlink**.
- Agent tool calls on a bound installation post as the shared Haus bot, and comments, reviews,
  issues, and pull requests end with a line naming the Agent
  ([Agent identity](../../specs/github-app-connection.md#agent-identity)). Agents also push as the
  bot ([Git on a Computer](../../specs/github-app-connection.md#git-on-a-computer)).
- Agents can read workflow runs and logs, run or cancel workflows, and read security alerts.
  Notifications are not offered; [GitHub Triggers](triggers.md#github-triggers) cover that need.
- Unlinking an organization, disconnecting, or removing GitHub pauses its Triggers and tells their
  Agents once. The App stays installed on GitHub.
