---
summary: Server settings for remote MCP accounts and which Projects use each connection. GitHub is a built-in connection whose sign-in, organizations and repos live on Settings → GitHub (ADR 0064).
read_when:
  - changing Settings -> Connections
  - adding an MCP preset
  - changing connect, reconnect, disconnect, or a Project's connections
  - changing GitHub sign-in, installations, or what removing a GitHub connection does
---

# Connections

Server Settings -> Connections manages remote MCP server accounts. The page leads with
**Connected**: one borderless row per saved connection, each a brand tile, its name over its
account, and its status, opening the connection's page on press. **Explore connections** (beside the
title, and in the empty state) opens a dialog listing the presets not yet added, each with a **+**
button that adds it, and **Add custom connection**, which opens the add drawer. Adding a preset
keeps the dialog open and the new account joins Connected behind it. Product copy says
"connection"; "MCP" appears only where the custom form asks for an MCP server's address.

**Add custom connection** saves a custom MCP entry in Haus. For OAuth MCPs, **Sign in** then opens the remote
account's authorization flow; until that completes, the entry says **Sign in required**. Header
authentication uses **Add credentials** instead. Adding a connection does not grant Agents access.
A server address that resolves to a private or local network is refused with "This address isn't
allowed: it points to a private or local network."

The page follows Raft's flow: list MCP servers, add a remote endpoint, choose no auth, headers, or
OAuth, complete authentication in a browser window, and inspect the connected identity and
discovered tools. There is no Computer picker and no local or stdio transport.

Gmail, Google Calendar, MerchBase, Cloudflare, Kittl, X, CoinGecko, and Skool are presets for endpoint and auth defaults.
Connect Gmail and Google Calendar separately, then grant each account to a Project. Its Captains
and Tasks can read and change mail or events within the granted scopes. Connecting an account
doesn't start background monitoring. Reconnect older Calendar accounts to enable reviews.

A Gmail Project can list a message’s attachments and read selectable PDF text, plain text,
CSV or JSON. The reader accepts files up to 5 MiB and returns up to 24,000 characters from
the first 30 PDF pages or a UTF-8 file. It flags partial reads and cannot transcribe scanned images.

When Google pauses an action for review, the person who connected the account gets a Decision.
The preview also appears in the Captain chat or Task where other members can see it. Only the
recipient can answer. **Allow once** lets the Agent retry that exact action once within seven
days of the request. **Don’t allow** stops it. Google can allow some changes without a prompt.

CoinGecko connects to its free remote endpoint immediately
without an account or API key, subject to shared upstream rate limits. Agent access still requires
an explicit grant. GitHub is the one built-in connection
([ADR 0045](../adr/0045-github-is-a-built-in-connection.md)). It is not listed on this page or
offered in Explore connections: its home is Settings → GitHub
([ADR 0064](../adr/0064-repos-are-added-by-name-and-cloned-when-needed.md)), and an old
connection URL for it redirects there. A Project grants its tools in that Project's settings,
under **Connections**. **Connect**, in Settings → GitHub's Account section, signs in through the Haus
GitHub App, and Server keeps the expiring user token refreshed. Agent tool calls on an account with
a bound installation post as the shared Haus bot; a call on an account with none is refused, and
only reads that name no account, such as code search, run as the signed-in person. Agents with this
connection also push from their worktrees as the bot ([Git on a Computer](../../specs/github-app-connection.md#git-on-a-computer)). Comments, reviews, issues, and pull requests end
with a line naming the Agent ([Agent identity](../../specs/github-app-connection.md#agent-identity)). Server asks GitHub's hosted MCP for
its default toolsets plus Actions, code scanning, and Dependabot, so Agents can read workflow runs
and job logs, run, rerun, or cancel a workflow, and read security alerts. Notifications are not
offered: GitHub's notifications API refuses GitHub App tokens, and GitHub Triggers cover that need.
The hosted MCP sees what both the App's permissions and the signed-in user allow. Beyond sign-in, a
GitHub connection binds **organizations** (installations of the App on an org or personal account,
with its chosen repositories) to this Server. **Add organization**, the **+** beside the page title, sends an
Owner or Admin to GitHub and binds the installation on return. An organization the signed-in user
owns that is installed but on no Server shows on the page in its place, with **Link …**, which binds
it. Either way the signed-in GitHub user must own the account (an organization admin, or
the user account itself), and an installation belongs to one Haus Server only. Each organization
is a section of the GitHub page listing the repos added from it, with **Add repository** in its
header, and **Manage access on GitHub** and **Unlink** in its `···` menu; the signed-in account's own
repos sit in the Account card. Organizations feed
`github` Triggers ([GitHub Triggers](../../specs/github-triggers.md)); unlinking one pauses
its Triggers and tells their Agents, and it stays installed on GitHub. X takes a token instead of a sign-in: pressing **+** asks
for an app-only Bearer token from the owner's X developer app, which lets Agents search and read
public posts on that app's credits. Existing standalone Factory connections use the named agent's `fa_` credential from Factory Settings → Agents. It connects to
`https://factory-agent.merchbase.co/mcp` and keeps that agent's Factory permissions. Skool opens an isolated browser tab in the Haus desktop app.
Sign in directly to Skool; Haus captures the resulting session and provisions the hosted connection
without showing internal tokens. Haus Server starts and supervises the bundled Skool connector; no separate service setup is required. Web users receive a desktop-required notice. After setup the
connection works from web and mobile while the desktop app is closed. Reconnect and additional
Skool accounts use the same desktop flow. A community is content within an account, not a preset.
Skool sessions can expire; reconnect in desktop when reads require sign-in again. This is browser
session authentication, not Skool OAuth. Token presets offer **Add token** while disconnected and **Replace
token** on the account menu instead of a header editor. Once added, a preset disappears from Explore connections, even while disconnected. Another
account can be added deliberately from the connection's page with **Add another account**. For a
sign-in preset (MerchBase) one press opens the provider's sign-in tab, adds the account,
and moves to its page, which shows it connecting until the sign-in finishes; the row shows a spinner
and ignores further presses meanwhile, and a failed or untrusted sign-in leaves the new account on
its page as **Sign in required**. X opens the token form instead. Deleting the last account makes the
preset available in Explore connections again; when every preset has been added the dialog says so.

MerchBase connects to `https://mcp.merchbase.co/mcp` with one OAuth sign-in. It can
provide RankWrangler, Atlas, Handmade, Fulfillment, Trademark Terminal, Factory, and
MerchBase tools. The tools available depend on the account and its selection.
When the connection offers `rankwrangler_product`, Amazon links and ASINs get previews
in chat. Agents still need explicit grants to call tools.

Existing standalone accounts keep their endpoints, credentials, and grants. You can
add MerchBase alongside them and choose which Agents get access before removing old accounts.

Cloudflare connects to its [official MCP](https://github.com/cloudflare/mcp) at
`https://mcp.cloudflare.com/mcp` through OAuth, with permissions selected during authorization.
It exposes Cloudflare API and documentation tools, including DNS and Workers operations.
Cloudflare requires sign-in and an explicit Agent access grant.

Kittl connects to its [official MCP](https://www.kittl.com/mcp) at
`https://mcp.kittl.com/mcp` through OAuth with dynamic client registration. Sign in with a
Kittl account to discover its design, image generation, and mockup tools. Adding Kittl does
not grant Agent access; enable it explicitly on the connection page.

Vercel is not a built-in connection. Previously saved Vercel accounts remain custom MCP
connections, retaining their credentials and Agent grants. Its official MCP requires approval of
Haus's hosted OAuth callback before web sign-in can work.

**Disconnect account** warns which Projects lose access, then clears active credentials, discovered
tools, and grants while keeping the MCP entry; a GitHub connection keeps its installations, and
its Triggers pause until the owning Agent's Project has it again. **Remove from Haus** deletes that entry and its
saved credentials, including for preset accounts; for GitHub it first removes every installation
from Haus, pausing their Triggers with one notice to each owning Agent. Only these two actions
remove Agent access. Signing in again uses the same connection and can reuse its configured OAuth
client and previously approved authorization-server origins. It keeps every Agent grant, and the
connection keeps working on its current account until the new sign-in completes; closing the
sign-in tab changes nothing. Replacing credentials or a token also keeps grants. Grants follow the
connection, not the upstream account: signing in as a different account gives the granted Agents
that account. Haus does not check that the account matches, because the Owner or Admin signing in
is the one choosing it.

When a provider rejects a connection's saved sign-in (an expired or revoked refresh token), Haus
drops the dead tokens and marks the connection **Sign in required**. Its Agent grants stay stored
but give no tools until someone signs in again, then apply as before. A momentary outage, where the
saved sign-in is still intact, leaves the connection connected and retries.

Connections belong to a Project, as in Capy. Each Project's settings page has a **Connections**
section with one switch per connected MCP server that offers tools; a connection's own page has
the same switches the other way round, one per Project under **Project access**. Turning one on
gives every agent in that Project all tools the connection exposes: its Captains and every Task
in it, whether a Captain or a person started the Task. An Owner or Admin flips the switches; a
Member sees them disabled. The tool names are read-only context, not individual permission
controls. A connection grant also covers tools the service adds later. Haus Server keeps the list
current in the background and listens for tool changes; no manual refresh is needed. Changes take
effect on each agent's next MCP discovery or call without resetting its conversation, and moving a
Captain to another Project gives it that Project's connections. The Captain panel shows no
connections of its own.

**Agent connection admins.** An Owner or Admin makes an Agent a connection admin by turning on
**Manage connections** on the Agent profile's **Permissions** page, opened from the profile's
`···` menu; Members do not see Permissions. A connection admin Agent manages the same switches
from chat with `haus connection list`, `grant --project`, and `revoke --project`, for any Project
on the Server. It cannot add, sign in to, disconnect, or remove connections, and it cannot make
another Agent a connection admin. Other Agents that run these commands are told to ask an Owner
or Admin. Each Agent-made change is logged with the acting Agent, Project, and connection ids. See
[Connections API](../api/connections.md#agent-connection-admins).

A Project's connections are its agents' only MCP access. Agents cannot add MCP servers themselves: MCP servers
an Agent writes into its execution runtime's own config are ignored (see
[MCP connections](../../specs/mcp.md#agent-execution) for the per-runtime contract).

A custom connection shows the MCP server's own icon when one can be resolved, and a tinted
monogram otherwise. Haus Server resolves and stores the image during discovery, so the settings
page makes no third-party image requests. MerchBase ships a bundled mark that appears before sign-in. Handmade, Cloudflare, MerchBase Atlas, and Fulfillment use their service-owned
MCP icon metadata or favicon. Presets share one branding lookup across Explore connections and Connected,
preferring homepage icon links before legacy favicons. Adding, signing in, or disconnecting an
account does not discard its service branding. Icons are stored when a connection is added,
connected, or refreshed, so opening Connections never waits on a third-party site; existing presets
with missing artwork recover it in the background after Haus Server starts. See [Connections API](../api/connections.md#connection-icons).

A connection has its own settings page at `settings/connections/<connectionId>`; the Settings rail
keeps Connections active, and the top bar reads `Haus › Settings › Connections › <name>` with
Connections linking back. An unknown or removed connection, including one just removed from its
own page, returns to the list. The page reads like a product page in a centered reading column
that scrolls with Settings. It leads with the server's mark and name, a `···` menu (Remove from Haus), and, while the connection still needs credentials, one primary **Sign in** or
**Add credentials** button; the server's own description follows when it offers one. Below come
ruled sections, actionable first: **Connected Account** (a card with the account label and its own
`···` menu for Sign in again or Replace credentials and Disconnect account, plus **Add another
account** for a built-in service; hidden for servers that take no credentials), **In Chat** for a
connection that adds chat chips (RankWrangler's product chips, named with one line and an inert
sample drawn by the real chip; see [Rich References](rich-references.md#connection-chips)),
**Project access** (one switch per Project; a new grant waits for sign-in), then the reference material: **Tools** (name chips with a count, collapsed to the first few
behind **Show all N**, expanding inline) and, for a custom connection only, **Information** (Server
address and sign-in kind). The credentials form, the
sign-in trust prompt, and the destructive confirmations stay dialogs over the page; Disconnect
and Remove name the Projects that lose access, and replacing credentials names the Projects that
keep access on the new ones.
