---
summary: Desktop tabs as equal pages with per-tab history, one or two panes, where clicks land (the sidebar and command menu go in the left pane, anything inside a page opens on the right, modifiers open beside the source, Settings is one per window), tab menus, drag and tear-off, persistence, the new tab page, in-app web pages, and the boundary with the person's own browser.
read_when:
  - changing desktop tabs, panes, tab multi-select, tab drag, tear-off, or where new tabs land
  - changing what the sidebar, command menu, a chip, a link, a modified click, a notification, or a web link does on desktop
  - changing desktop Task, Attachments, workspace, or Agent pages
  - changing the new tab page, desktop web pages, external-link opening, or browser session storage
  - changing tab shortcuts, find in page, page zoom, reopening closed tabs, or the tab and App menus
  - changing tab persistence per window
---

# Desktop tabs

The desktop App shows tabs in the window band
([ADR 0039](../adr/0039-desktop-tabs-are-equal-pages.md)). Every tab is an equal page with its own
back and forward history: a channel, a DM, Inbox, Tasks, Search, Settings, an Agent, a Task, a
workspace page, a chat's Attachments, a web page, or the new tab page. No tab is pinned or
unclosable, and a hidden tab keeps its scroll, draft, and drill-down. The web App has no tabs; it
keeps one routed page with the chat side panel.

## Tabs

A tab shows a mark and a title that follow its page and borrow what the sidebar shows: a channel's
icon and color, an avatar, a section glyph, a Task's title, or a web page's favicon. A tab still
loading keeps an empty mark and title. The tab names the page, so pages have no breadcrumb band;
a page's controls sit at the end of its pane's row.

Each pane's row always shows, even with one tab. Tabs shrink evenly down to mark-only and the row
never scrolls. The window's one Back and Forward sit beside the traffic lights and step the focused
pane's tab: a web page's own history first, then the tab's.

The tab right-click menu follows Chrome's: New tab to the right, Duplicate, Copy link (the Haus
link for an App page), Reload and Open in default browser for web pages, a chat's own Channel or
DM submenu, Move to the other pane, Move to new window, and the Close commands. On a selected tab
every command acts on the whole selection. The native **Tab** menu offers the same moves for the
focused pane.

## One pane or two

A window shows one pane or two side by side, each with its own row. The second pane appears when a
page opens to the right or a tab moves there, and it closes with its last tab. The divider keeps
each pane at least 420px. Pressing inside a pane makes it the **focused pane**, which tab
shortcuts act on. The sidebar and command menu always act on the left pane.

- **Multi-select** works like Chrome's within one row: Command-click, Shift-click, and
  Shift-arrow. Command-W closes every selected tab, and Command-Shift-T reopens them one at a time.
- **Drag** reorders a tab or a selection within its row or into the other row. Space picks up a
  focused tab for keyboard moves. Motion stops under reduced motion.
- **Tear-off.** Pulling a tab off the band opens a new window under the pointer with that tab,
  page and history live. Dropping it on another window's band on the same Server joins that row.
  Windows on another Server refuse it.
- Closing the window's last tab leaves a fresh Home tab, as in Capy. Command-Shift-W closes the
  window.

## Where things open

Where a click lands depends on the surface clicked, not on the destination
([ADR 0046](../adr/0046-the-sidebar-goes-pages-open-to-the-right.md)).

- **Go: the sidebar and the command menu** navigate the left pane's selected tab in place. They
  never open a new tab.
- **Open: anything inside a page.** A chip, an avatar, a link, a card, an Inbox row, a Search
  result, an Activity row, a notification, a deep link, and Command-F open a new selected tab in
  the right pane. A right-pane tab already showing that page is selected instead. Search and
  Activity work as a list on the left with details on the right.
- **Stays in its tab.** A page's own drill-down, such as a Settings section or an Inbox Unread
  card, navigates its tab. A plain link inside a web page navigates that page.
- **Modifiers.** Command-click or middle-click opens a background tab right after the source tab;
  Shift-click opens it selected. A sidebar row's menu offers Open, Open in new tab, and Open on the
  right.
- Several opens from one tab keep their order, as in Chrome.
- **Settings** is one tab per window. Command-comma selects it wherever it is.
- An address saved before Threads were removed opens its Channel or DM at that message
  (`apps/website/src/features/servers/retired-routes.ts`).

## Persistence

Tabs persist per window and per Server: panes, order, shown tabs, and each tab's history and cheap
page state. They live in session storage, so they survive a reload and end with the window. A new
window opens one tab; no window inherits another's tabs. Web pages restore their address, not
their session.

Shown tabs and a few recent hidden tabs stay mounted. A hidden tab runs no effects, so it holds no
subscriptions and never marks a chat read. A chat counts as viewed only while its tab is shown in a
focused window.

## Shortcuts

Shortcuts act on the focused pane, whether the App or a web page has focus. The table lives in
`apps/website/src/hooks/browser/browser-shortcut-keys.ts` and, for keys a web page would take
first, `apps/website/electron/browser-shortcuts.cjs`. Command means Control off macOS. Command-R
reloads a web page and refetches an App page's data; it never reloads the Haus App. Zoom acts on
the focused web page per site, or on the App when no web page is focused.

## The new tab page and web pages

Command-T opens the new tab page at the end of the focused row: an address field and up to eight
recent sites. Choosing one turns the same tab into that web page.

A web page has one toolbar: Reload, an address field, and Open in default browser. The address
field suggests recent pages and offers Search Google for text. Find in page opens a row under the
toolbar. Links inside a page stay in Haus; `mailto:` opens the mail app and other schemes are
blocked. The page's right-click menu covers links, images, selections, and navigation.

The Settings → Preferences switch **Open links in your browser** sends links clicked in the App to
the default browser instead. Links inside a web page stay in Haus either way.

## The person's browser stays separate

Pages share a persistent `haus-browser` partition, separate from the App's own session, so site
logins survive restarts. Downloads and site permission requests are off. Haus imports no cookies,
passwords, or history from the person's own browser, and Agents never reach these pages. How
Electron hosts the views is in [Desktop web views](../internals/app.md#desktop-web-views).
