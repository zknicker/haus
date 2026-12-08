---
summary: Every desktop tab is an equal page with its own history, in one pane or two. Tabs multi-select, drag, and tear off Chrome-style. The sidebar and command menu navigate the left pane in place (Go); anything inside a page opens a new tab on the right (Open).
read_when:
  - changing desktop workspace tabs, panes, tab multi-select, tab drag, tear-off, or cross-window drag
  - changing desktop routing, per-tab history, or how hidden tabs keep their state
  - changing what a sidebar row, command menu result, chip, link, notification, or deep link does on desktop
  - changing tab persistence, reopening closed tabs, or moving tabs between windows
status: accepted
---

# ADR 0039: Desktop Tabs Are Equal Pages

## Context

The desktop window once had a primary routed tab that could not close plus satellite tabs in a
side pane. You could not close the channel and keep a web page, Command-W needed a rule table, and
where a destination landed depended on its kind. A later open rule grew into five stacked
conditions a person could not see, so the same sidebar click sometimes navigated and sometimes
selected a tab elsewhere.

## Decision

- **Every tab is an equal page.** A tab can show any destination: a chat, a section, an Agent, a
  Task, Settings, a web page, or the new tab page. Each has its own back and forward history and
  keeps its state while hidden (scroll, draft, drill-down). No tab is primary or unclosable.
- **One pane or two,** each with its own tab row. There is no layout toggle. Closing a pane's last
  tab closes the pane. Closing the window's last tab leaves a fresh Home tab, as in Capy.
- **Two verbs, chosen by the surface clicked.** Go (a sidebar row or command menu result)
  navigates the left pane's selected tab in place and never opens a tab. Open (anything activated
  inside a page, plus notifications, deep links, and Find) adds a selected tab to the right pane,
  creating it if needed, and reuses only a right-pane tab already on that page. Command-,
  middle-, and Shift-click open a tab beside the clicked-from tab. Settings is one tab per window.
- **Chrome is the reference for tab mechanics:** multi-select within one pane's row, commands that
  act on the selection, the tab context menu and App Tab menu, live drag within and between rows,
  tear-off into a new window, drop into another window on the same Server, and Reopen Closed Tab
  one tab at a time. Pin, rename, mute, and groups are skipped.
- **The new tab page** is a browser start page: an address field and recent sites, nothing
  chat-related.
- **Tabs persist per window.** The selection is never persisted.
- Desktop only. The web App and iPhone have no tabs.

## Consequences

- Where a click lands depends only on what was clicked and the modifiers held, never on the
  destination's kind or which pane was focused last.
- Search and Activity read as master and detail: the list stays left, rows open right.
- A one-tab window is an ordinary window, so tear-off and cross-window drag stay coherent.
- [Browser tabs](../features/browser-tabs.md) holds the full shortcut table and menu contents.
