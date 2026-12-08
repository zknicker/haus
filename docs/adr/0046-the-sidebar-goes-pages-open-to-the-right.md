---
summary: Approved desktop navigation model with two verbs chosen by the surface clicked; Go (a sidebar row or a command menu result) navigates the left pane's selected tab in place, always, and Open (anything activated inside a page, plus notifications, deep links, and Find) opens a place (a chat, an Agent, a Task, Search, Inbox) as a selected tab right after its source in the source's own pane, reusing another tab in that pane already on that page, and opens side content (web pages, artifacts, a chat's Files) in the right pane beside the source, creating it in a one-pane window (amended 2026-12-08); the sidebar row menu's Open on the right, drag, and Move to right pane are the person's own splits; Command-, middle-, and Shift-click open a new tab right after the clicked-from tab in its pane everywhere; Settings is a page pushed onto the left pane's selected tab (amended 2026-11-24); an Inbox Unread card's plain open navigates its own tab.
read_when:
  - changing what a sidebar row, the command menu, a chip, an in-app link, a web link, a notification, or a deep link does on desktop
  - changing Command-, Shift-, or middle-click, or Command-Return, on any desktop link, row, or button
  - changing which pane or tab a desktop navigation lands in, or when an existing tab is reused
  - changing how Settings opens on desktop or the Settings back button
  - changing Inbox, Search, or Activity row opening on desktop
---

# 0046 The sidebar goes; pages open to the right

## Status

Accepted, 2026-10-12. Amended 2026-11-01: an Inbox Unread card's open stays in its tab (see
**Inbox cards stay in their tab**). Amended 2026-12-08: a place opened inside a page stays in the
source's pane; only side content (web pages, artifacts, a chat's Files) opens to the right (see **Open**).
Supersedes the **Navigation rules**, **Which tab is current**, and **Settings
is a tab** sections of [ADR 0039 Desktop tabs are equal pages](0039-desktop-tabs-are-equal-pages.md).
Everything else in ADR 0039 stands: equal tabs, one pane or two, multi-select, drag, tear-off, the
tab and App menus, shortcuts, the new tab page, unread clearing, mounting, windows, and persistence.

## Context

ADR 0039's open rule grew into five stacked conditions a person cannot see: a window-wide "select
an existing tab on that page" that could jump to a forgotten tab in the other pane, per-kind
exceptions (an Agent profile or Settings opens a new tab, a Thread opens in the right pane), a
web-page exception (a place opens beside a web page instead of replacing it), "with two panes an
in-page link acts on the other pane", and a sidebar bound to whichever pane was last focused. The
same sidebar click sometimes navigated and sometimes selected a tab elsewhere, and the person had
no way to predict which.

## Decision

**Two verbs, chosen by the surface you click.** Where a click lands depends only on what you
clicked and which modifiers you held, never on the kind of destination, which pane was focused
last, or what other tabs happen to be open.

**Go: a sidebar row or a command menu result.** A plain click (or Return) navigates the **left
pane's** selected tab in place, pushing onto its history so Back returns, and focuses the left
pane. It does this whichever pane was focused, whatever the destination (a channel, DM, Inbox,
Tasks, Search, an Agent profile, a Thread), and whatever the tab shows, a web page or the new tab
page included. Go never opens a new tab and never selects an existing tab elsewhere.

**Open: anything activated inside a page.** Threads (reply counts, previews, Reply in thread),
Agent avatars, names, and profile links, reference chips (Agent, chat, Thread), `haus://` resource
links, artifact cards, Files, web links (App links, `target=_blank`, website and pull request
chips), Inbox rows other than Unread cards, Search results, Activity rows, a sidebar row's View profile, Files,
and Tasks, a chat tab's menu actions, notifications, deep links, and Command-F's Search page all
Open. Where it lands depends on whether the destination is a place in your flow or something you
want to see next to your chat, as in Codex and Claude Code.

- **A place opens in the source's own pane.** A chat, an Agent or Captain, a Task, a profile,
  Search, Inbox: a selected tab right after the source tab, by Chrome's opener rule (consecutive
  opens from the same source run after the previous one). When another tab in the source's pane
  already shows that page, Open selects it (pushing a deeper address, such as a task, onto it)
  instead of duplicating it. It never creates a split.
- **Side content opens in the right pane.** A web page, an artifact, or a chat's Files opens as a
  selected tab in the right pane beside the source, creating that pane in a one-pane window. A
  right-pane tab already on that page is selected instead. When the source is itself in the right
  pane, the new tab lands right after it.
- **Reuse never crosses panes** for places, and never reaches another window.
- **No source** (a notification, a deep link, Command-F): the focused pane's selected tab is the
  source. For a web link, the source is the link's own tab, not the focused one.

**Splits.** Beyond side content, the second pane comes only from the person: the sidebar row
menu's Open on the right, dragging a tab, or the tab menu's Move to right pane. Amended
2026-12-08: Open used to put every place in the right pane too, and a Captain chat beside an Agent
profile in a cramped right pane was unusable.

**Inbox cards stay in their tab.** An Unread card already holds its newest message and the
conversation's composer, so opening it (its name, Return, **N earlier**) means leaving triage for
the conversation, not glancing at a detail. A plain open navigates the Inbox's own tab, in
whichever pane it sits, pushing onto its history; Back returns to the Inbox on the card that took
the read card's place. Modifiers keep their table below. The Inbox's other rows (Agents, live
work) still Open. Mechanically, the card's push carries `tabStayState`, which turns a page's
plain push into a push in its own tab.

**Stays in its tab.** A page's own drill-down, a push to the same page (a Settings section, an
Agent profile card or section, a search filter, a task inside Tasks, an Inbox filter), navigates
its own tab. The new tab page's address field turns that same tab into the web page. A plain link
inside a web page navigates that page.

**Modifiers are universal.** On every link, chip, row, avatar, card, button, sidebar row, command
menu result, and menu item, following Chrome's dispositions:

| Gesture | Result |
| --- | --- |
| Command-click or middle-click | New background tab right after the tab clicked from, in that tab's pane |
| Shift-click or Command-Shift-click | The same new tab, selected, focusing its pane |
| Command-Return on a sidebar row or command menu result | Same as Command-click |

For a sidebar row or command menu result, the tab clicked from is the left pane's selected tab.
A modified click never reuses an existing tab, and a modified click on a Thread opens beside its
source like any page. The intent is captured at click time, so it survives any asynchronous work
before the navigation. Command means Control off macOS. Middle-click never autoscrolls.

**Sidebar row menu.** Open (Go), Open in new tab (a background tab after the left pane's selected
tab), Open on the right (a selected tab in the right pane, created when absent: the one menu item that splits the window), and, where they apply, View profile, Files, and Tasks (Open).

**Settings is a page.** Amended 2026-11-24, copying Capy and Linear: Command-comma and the
sidebar's Settings button push Settings onto the left pane's selected tab, like a Go; a tab
already in Settings keeps its section, and a deeper address is pushed. Modified clicks open a
new tab as anywhere. Inside Settings, sections stay in the tab. Settings' Back row steps the tab
back to the page before Settings, or shows your last chat in place when the tab started there;
the web's Back row is a link to your last chat.

**Scope.** Desktop only. The web App keeps one routed page with its chat side pane; iOS is
unchanged.

## Consequences

- The window-wide existing-tab match, the per-kind placements, the web-page exception, the
  "other pane" rule for in-page links, and the sidebar's dependence on the focused pane are gone.
  One sentence per verb describes every plain click.
- A sidebar click can replace a web page or a tab the person meant to keep; Back returns, and
  Command-click keeps it.
- Opening a place never changes the window's layout; only side content opens the right pane.
- Two tabs may show the same page when they sit in different panes, or through a modified click.
  Both stay live off the same synced queries.
- Notifications and deep links to a place land in a new tab beside the focused pane's selected
  tab, rather than replacing it.
