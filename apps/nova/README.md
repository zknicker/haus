# Haus Nova

Run the native Mac client beside the Electron app. Nova is a local development build.
Start a Task from Home or open a chat on one Haus Server. Nova supports inline replies,
reactions, file attachments and an image viewer.

## Launch

Use macOS 26 or later, a Metal-capable Mac, Xcode with its Metal toolchain, Odin,
`dev-port` and the [Haus development setup](../../docs/operations/development.md).

1. Start `bun run dev --headless` at the repository root. An existing `bun run dev` works too.
2. From this directory, run `./nova.sh open`. The signed local bundle is
   `.build/Haus Nova.app`. It connects to this checkout’s loopback Server on `dev-port 3`.

## Home and conversations

Choose a Project, Machine and model on Home. Type a prompt and click Send or press
Return. Shift-Return inserts a line break. A successful start opens the Task beside
Home. Click the compose icon beside the tabs or choose Go → New Task to return to Home.
The worktree Server owns real writes. With an attached Computer, a Task can start an
Agent turn. Use the isolated comparison below for an inert demo.

In an active Task, choose **Turn details** beside the current step to inspect tools.
Use **Answer…** under a Decision or open it in Inbox. Escape keeps the composer draft.
For owners and admins, **Stop Agent** clears queued messages across chats and stops child
Task Agents. **Start Agent** allows new messages. Send a follow-up to continue.
If you closed the dialog, open the Task through **Find tasks** to start its stopped Agent.
[Live checks](parity/README.md#live-task-checks) use a separate development Server.

Click a conversation, type a message and press Return or click Send. Messages and read receipts
go to the worktree Server. The latest visible message counts as read while the window has
focus. A hidden channel can still gain an unread badge.

- Select text directly in the conversation. Right-click a message to reply or add a reaction.
  Escape cancels a reply. Click a quoted reply to reveal its original message.
- In a chat, Shift-Return or Command-Return adds a line. Deleting the last line break
  brings the controls back beside the text when it fits. Long drafts scroll inside the field.
- Type `@` for a person or Captain, `#` for a Project or `$` for a skill. Use the arrow
  keys to choose a result, Tab to insert it and Escape to dismiss the list. Select a
  posted Project reference to open its chat or a Captain reference to read the profile.
- Scroll up to load older messages. Jump to latest returns to the end. The typing strip
  stays above the composer as Captains join and finish.
- Click your reaction to remove it. The other participants' reactions stay in place.
- Attach files, paste or drop them in the composer. Click an image to zoom or move between
  images with the arrow keys. Escape closes the viewer.
- You can start another draft during a send. If delivery fails, the original message can be
  retried without replacing the newer draft.

## Commands and sidebar

- Press Command-K or click Search. Search for a section, chat or active
  Task. Use the arrow keys and Return to open it. Escape returns to your draft.
- Press Command-F in a conversation to search messages by text, author, chat and date.
  Select a result to open its message. Escape clears the query, then closes search.
- Use + to start a Task, create a Project or create a Captain with a Project, Machine
  and model. Right-click a Captain and choose Profile to inspect the saved choices.
- Right-click a Project to archive it. Choose Archived projects from another
  Project’s menu to read recent messages and restore a Project.
- Control-Command-S hides or shows the sidebar. The rail stays visible. Option-Command
  plus 1 through 5 opens Inbox, Work, Find tasks, Drive or Activity in the current tab.
  Find tasks shares the Work icon. Use Command-[ to go Back.
- Open a row to answer a Decision, edit an Issue, inspect a Task or see an Agent turn.
  Filter Activity by Captain. Command-R refreshes the current section.
- In a chat, open a Task below its source message, change a claim from its chip or
  open Turn details to inspect tool output during a live run.
  The command menu searches destinations on this Server. It doesn’t search messages.
- Choose Go → Focus Sidebar, then use the arrow keys. Return opens the row.
  Space picks up a Project or Captain, the arrows move it, Space drops it and
  Escape cancels. `#all` always stays first. Order is local to this Mac.
- Right-click a Captain and choose Move to folder. A new folder can include the
  Captain in one step. Right-click a folder to rename or delete it. Deleting a
  folder returns its Captains to the main list.
- Click Captains or a folder to fold or expand it. Folding stays local. Folders
  belong to your account on the worktree Server.

## Captains, preferences and Drive

- Right-click a Captain and choose Profile. Open Reminders to follow a result, Triggers
  to create and test a webhook, Skills to import a skill or Usage to inspect token totals.
  A webhook secret appears once. Keep it private.
- Use Haus Nova → Appearance (Command-,) to change the theme and text size across windows.
  Notifications start off. Enabling them from the same menu can request macOS permission.
- In Drive, choose an area to browse. Return opens a folder and Command-Up goes back up.
  Drop files to upload them. Select multiple rows to move them together. Right-click a
  file to open Revisions or Sharing.

## Conversation tabs

- Click a conversation to navigate in place. Shift-click opens it in a selected tab.
  Command-click or middle-click opens a background tab.
- Use Command-[ and Command-] for Back and Forward in the selected tab. Command-R
  refetches the conversation. Shift-Return on a sidebar row opens a new tab.
  Command-Return opens one in the background and leaves focus on the row.
- Drag a tab along its row or to another window’s conversation tabs. Command-Option-Shift
  plus Left or Right moves the selected tab. Right-click a tab to move it to a new
  window. Keep another tab in the source window when using that menu.
  A shared draft stays put while another tab in that window shows the same chat.
- Command-N opens a separate window. Command-Shift-W closes it.
- Command-1 through Command-8 select by position. Command-9 selects the last tab.
  Command-Option-Left and Right cycle through the row.
- With multiple tabs open, Command-W closes the selected tab. Middle-click closes the
  tab under the pointer. Command-Shift-T restores the last closed tab with its history.

Click an explicit web link in a message to open a web page beside the chat. Drag the divider
to resize the panes. Sidebar navigation changes the chat while the page stays open.
Use View → Swap Chat and Web Panes or Option-Command-X to trade sides. Control-Command
plus Left or Right focuses the pane on that side. Closing the last web page restores
the full-width conversation.

Agent pages open beside chat in an isolated viewer. Their scripts can run locally.
External assets and outgoing navigation are blocked. Ordinary website tabs share
a separate website session across Nova windows.

On a normal quit, Nova saves window frames, open tabs, history, chat draft text,
web URLs, sidebar visibility and split position in Application Support under
`Haus Nova/Workspaces`, scoped to the local Server and viewer. Reopening reloads the
web pages. Live website state, Home prompts, reply context, files and failed or
in-flight sends do not persist. The browser has only been exercised with local test pages.
A tab transfer moves one conversation or destination at a time. Browser tabs stay in
their window.

## Verify

`./nova.sh check` compiles each Odin feature with Haus Kit, builds the shell and the Swift
packages, tests tab history, drafts and retries, compiles Metal and verifies the signature. Run
`./nova.sh compare <journey>` for an [isolated desktop comparison](parity/README.md).
See the [inventory](parity/inventory.json) for journey names. Drive uploads, revision
restore and page comparisons need `versitygw` on PATH for isolated object storage.
The `shell.sidebar` and `shell.tabs` checks require `--foreground` because they use a real
sheet or active window. These checks bring apps to the front and need an idle, unlocked Mac.
See [Strata](../../docs/internals/strata.md)
for ownership, review and evidence rules, and [the sprint plan](PLAN.md) for scope.
