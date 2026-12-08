---
summary: Issues in the App. The Issues page with For you, Assigned to me, Created by me, Mentioned, and All tabs, Project, assignee, and label filters, a list by status and a board with drag to move; the Issue page with its property chips, linked Tasks, sub-issues, activity, and comment box.
read_when:
  - changing the Issues page, its tabs, filters, list, or board
  - changing the Issue page, its property chips, sub-issues, linked Tasks, activity, or comment box
  - changing how the App reads or refreshes Issues
---

# Issues

An Issue is a backlog card coded like `GEN-12` ([Issues](../../specs/issues.md)). The open Issues
assigned to a Captain are its work queue. The App shows Issues at `/s/:slug/issues` and each one at
`/s/:slug/issues/<code>`. Issues sit in the icon rail, in Cmd+K, and as their own desktop tab.

## The Issues page

- **Tabs**, as in Capy: For you (Issues you subscribe to), Assigned to me, Created by me,
  Mentioned (your `@handle` in the description or a comment), and All.
- **Filters**: Project, assignee, and label. The tab, filters, and layout live in the URL.
- **List**: one collapsible group per status (In progress, Todo, Backlog, Done, Canceled). A row
  shows the status, code, title, sub-issue progress, labels, due date, priority, assignee, and age.
  Its menu changes the status or copies the code or link.
- **Board**: one column per status. Dragging a card, or moving it with the keyboard, to another
  column sets that status. The card moves at once, then settles to the Server's answer or springs
  back on a refusal.
- **New issue** files one in a Project. Owners and Admins manage the label catalog from the page
  menu.

## The Issue page

The code and age, the title, then chips for status, priority, assignee (a person, a Captain, or a
Task), due date, and labels; each chip edits the Issue. Below come the description, the linked
Tasks and their pull requests, sub-issues with "x/y closed", and the activity feed (All or
Comments) with its comment box. Subscribe and the Issue menu sit in the header.

Each Issue event has its own stream (`issue.onCreated`, `issue.onUpdated`, `issue.onCommented`,
`issue.onSubscriptionUpdated`), which refreshes the lists and details that hold the Issue.
