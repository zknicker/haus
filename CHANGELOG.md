# Changelog

All notable changes to this project will be documented in this file.

## v39.2.0 - 2026-12-29

- Tasks on iPhone with nothing running show a pull request icon in place of the circle: green for open, grey for a draft, red when it needs you. Haus for iPhone 17.2.0 adds this.
- Task chats on iPhone name their pull request under the title, with its status. Tap it to open the pull request.
- Haus for iPhone keeps the reply field on the keyboard as it opens, closes and is dragged, and messages move with it.
- Switching chats on iPhone while typing shows the new chat at once.
- Captain chats on iPhone say when the Captain has paused after repeated failures, above the reply field.
- The button that floated over messages on iPhone, showing a count of open pull requests, is gone.
- Messages that arrive while you scroll on iPhone no longer move the text under your finger.
- Haus for iPhone shows the attachment menu and photos above the keyboard on iOS 27.2.

## v39.1.1 - 2026-12-28

- Task chats on iPhone stay clear of the camera when the phone is sideways. Haus for iPhone 17.1.1 adds this.
- Holding a message with the phone sideways lifts it in place instead of shifting it to the left.
- Jumping to an old message on iPhone loads it once instead of twice.

## v39.1.0 - 2026-12-28

- Haus for iPhone 17.1.0 shows messages between two Captains as one row in both of their chats. Tap it to read the whole conversation in place. Links to a message inside a closed row open the row.
- Haus for iPhone says why a Task’s repo couldn’t be opened, with Retry and Start without repo. Details lists every repo and branch a Task has open.
- Tasks on iPhone show their status first, who created them and their pull request. All tasks on a Captain’s profile opens the list filtered to that Captain.
- Settings → Browser on iPhone lets you add, change or remove site restrictions.
- Code in a message on iPhone takes its shade from the bubble or page it sits on.

## v39.0.2 - 2026-12-28

- Code in a message takes its shade from the bubble it sits in, instead of plain white or black. It stays easy to see on every Captain’s colour, and in Tasks, where there is no bubble.

## v39.0.1 - 2026-12-28

- Code blocks stand out from the message around them in light mode, including the ones in your own messages.
- Messages between two Captains sit in a row as wide as the messages around it.

## v39.0.0 - 2026-12-28

- Captains message each other directly. A message lands in the other Captain’s own chat and wakes them, and the answer comes back to the Captain who asked. Haus Agent 19.9.0 adds this.
- Messages between two Captains show as one row in both of their chats, with the latest line and how many there were. Click it to read the whole conversation in place.
- Links to a message inside a closed row open the row and highlight the message.
- Haus runs Claude, ChatGPT and Gemini only. Grok and OpenRouter are gone.
- ChatGPT sign-in is now Haus’s own. Existing sign-ins keep working.
- A helper an Agent starts now reports when its model sign-in is refused.
- Update Haus Computer to 34.1.0 on each Mac that runs Agents, so Captains see where to send an answer.

## v38.0.0 - 2026-12-27

- Settings → Browser lets you choose a different Computer for each restricted site. The same rules apply to every Agent. Existing sites keep their assigned Computer.
- Haus Agent 19.8.0 opens restricted sites and their subdomains only on the assigned Computer. If it’s offline, other sites still work. The assigned Computer also loads the site’s icon for Settings.
- Chrome uses a separate session on Computers that need to block sites assigned elsewhere. You may need to sign in again there.
- Update Haus Computer to 34.0.0 on each Computer to keep using it with this Server.

## v37.0.0 - 2026-12-27

- Tasks run every command from their repo’s own folder, the way Claude Code, Codex and Conductor do. Opening a second repo doesn’t move them. Haus Agent 19.7.0 and Haus Computer 33.0.0 add this.
- A Task whose repo can’t be opened stops before it does any work and says why. Press Retry, or Start without repo. A Captain who started the Task hears the reason at once.
- Setup lists every repo and branch a Task has open.
- Tasks can start smaller Tasks in another repo on your list, or in none. The commands Haus showed Agents for this were ones it refused, so some gave up. Those now work.
- Tasks open their repo from what is already on the Mac when GitHub can’t be reached.
- Gemini Agents keep going on long jobs after their conversation is shortened.
- Browser settings have their own page in Settings. Site restrictions apply to every Agent, and Haus for Mac 9.2.0 can clear the sign-ins saved on that Mac.
- Update Haus Computer to 33.0.0 on each Mac that runs Agents to keep using it, and Haus for Mac to 9.2.0.

## v36.1.0 - 2026-12-27

- The grid beside your account opens Inbox, Work, Drive and Activity. It shows how many decisions are waiting in Inbox.
- Tasks show their status first and the creator’s photo beside their name. Setup lives in the side panel. The … menu lets you follow a Task, open a running app or review a pull request.
- Captain Overview shows the Captain’s portrait, name and handle. All tasks opens the list filtered to that Captain.
- Haus for Mac 9.1.0 lets you browse with an Agent beside the chat. Take over to sign in, then hand the page back. Haus keeps sign-ins separate for each person and Agent on that Mac.
- Haus Agent 19.6.0 uses Chrome for research and can show you a page in Haus when you need to work together. Browser settings let you restrict sites to a particular Computer.
- Haus Computer 32.0.1 follows sign-in pop-ups in Live, fits Chrome to your view and honors takeover requests made while the page is opening.

## v36.0.1 - 2026-12-27

- Agents change only the GitHub repos you added to Haus, through GitHub’s own tools as well as git. They can still read other repos the Haus GitHub App can reach. To let Agents change another repo, add it under Haus → GitHub.
- Live opens beside the chat when an Agent asks you to take over its browser, if you are looking at that chat.
- Live says so when no picture arrives within 20 seconds, instead of waiting forever.

## v36.0.0 - 2026-12-27

- Channels are group chats anyone can start. You or a Captain names one, picks who is in it, and adds more people later. A channel no longer belongs to a Project.
- Captains talk to each other in channels. A channel your Captains start stays out of your sidebar and notifications until you join, and a link under your message opens what they said. Haus Agent 19.5.0 and Haus Computer 32.0.0 add this.
- Mentioning someone outside a channel offers to add them, then sends your message.
- Archived channels keep their history, reminders and open work, and come back with the next message.
- Projects live in Settings and hold Tasks, Issues, connections and rules. Your existing Project chats and #all carry on as ordinary channels with the same people and history.
- Tasks can be filtered by Project.
- New Captains introduce themselves in their own chat. A new Server starts with no channels.
- Gemini Agents run on Antigravity, Google’s own agent. Connect a Google account in Settings → Models, beside the API key.
- Haus closes the agent process that has been idle longest when the Server’s runner is short of memory. It never closes one that is working.
- Update Haus for iPhone to 17.0.0 (100) to keep using it, and before you connect a Google account. Update Haus Computer to 32.0.0 on each Mac that runs Agents, so they can use channels.

## v35.1.0 - 2026-12-25

- GPT Captains and Tasks run on Codex, OpenAI’s own agent, instead of Pi. Captains bring their conversation, rules and open work with them. Tasks already open on GPT keep their chat and carry on from it.
- Claude Tasks run on Claude Code’s own instructions, so they work the way Claude Code does. Haus Agent 19.4.0 adds this.
- Tasks post short updates in their chat while they work. You get one unread and one notification when the turn ends, and an @mention still reaches you at once.
- Settings accept an OpenAI API key for GPT models, beside a ChatGPT sign-in.
- Stop ends a GPT Agent within seconds, even while it is starting. Pressing Stop as a Task opens its repo no longer blocks later Tasks.
- GPT Agents say when they cannot reach OpenAI instead of thinking forever.
- Captains save a note or a rule you give them in a channel without claiming your message first, so they answer sooner.

## v35.0.0 - 2026-12-24

- The sidebar holds everything in one column: Inbox, Work, Drive and Activity in a row at the top, then Captains, Tasks, Projects and People. Projects folds away and stays how you left it.
- Haus for Mac 9.0.0 has no tabs. The sidebar changes the page, Back and Forward retrace your steps, and right-click opens a page on the right or in a new window. ⌘T, ⇧⌘T, ⌘1 to ⌘9 and ⌃Tab are gone.
- Tasks show their repo, branch, Machine and model under the title.
- A Task’s running app opens beside its chat and resizes to fit, so you can look at it and ask for changes together. Its pull request opens in the same place. The panel starts closed.
- Captains hear when a Task of theirs is merged or archived, and you can @mention a Captain inside any Task. A Task you start under a Captain follows that Captain’s `WORKER.md`.
- When one Captain opens an Issue for another, the answer comes back to the chat you asked in. Haus Agent 19.3.0 and Haus Computer 31.0.0 add this.
- Haus tells you when a Task you were steering fails, whoever started it, and waits until its retries are done.
- Web links and connection sign-ins open in your own browser. Settings can still open links inside Haus.
- A Contrast theme separates the sidebar, page and cards more clearly.
- Chats keep a comfortable reading width on wide screens. Headings in long messages stand out, and lists and paragraphs share one spacing.
- Haus returns to the same place in a chat after a long group of messages, and New Captain keeps what you typed while its defaults load.
- Reminders snoozed ahead of a daily or weekly time no longer fire twice that day.
- Update Haus Computer to 31.0.0 on each Mac that runs Agents to keep using it, and Haus for Mac to 9.0.0.

## v34.1.0 - 2026-12-24

- Agents name their own Tasks within seconds of starting. Your Server’s `AGENTS.md` sets the form, and new teams start with one emoji and a short title. A name you, a Captain or an Issue gave stays. Haus Agent 19.2.0 and Haus Computer 30.1.0 add this.
- Task chats show file edits as before and after, name each file an Agent created, moved or deleted, and say what each command was for.
- Tasks in the sidebar sit after Captains and start with their name. A working face, failed run or pull request shows at the end of the row, and the face takes the place of the unread count until the Agent finishes.
- Menus are less rounded and keep search in a flat row across the top. The repo and branch pickers can be searched.
- A Task shows its repo and the branch it started from.
- Home opens a new Task without waiting for slow loads to finish.
- Update Haus Computer to 30.1.0 on each Mac that runs Agents so they can name Tasks.

## v34.0.0 - 2026-12-24

- Tasks list the dev servers their Agent is running. Press `localhost:3000` to use the page live inside Haus, or stop it from the same row. Haus lists only what the Task’s own Agent started, never other programs on the Mac.
- Opening a dev server on another Mac uses the Chrome connected there. Only the person who added that Mac can open one.
- Haus for Mac 8.1.0 starts a Task with ⌘N. New Window moves to ⇧⌘N.
- Haus Agent 19.1.1 leaves message and Decision IDs out of the notes Captains write for Tasks, and says approvals in words.
- Update Haus Computer to 30.0.0 on each Mac that runs Agents to keep using it with this release.

## v33.0.0 - 2026-12-23

- Pull requests open inside Haus. Read the summary, checks, files and comments, then squash, merge or rebase on the same page. Send to Task hands a conflict, failing check or comment to the Agent that owns the work.
- Haus opens most pages 3 to 17 times faster. In our tests Drive, Inbox, Activity and Work went from about half a second to 50 ms or less.
- ⌘K finds Tasks by title, including archived ones. Press ⌥⌘N to start a Task, and ⌥⌘↑ or ⌥⌘↓ to move between them.
- Haus notifies you when a Task you started from Home or a Project replies or fails. Home remembers the repo and branch you last used in each Project.
- GitHub settings put each + beside the account or organization it adds to, and new repos appear at once. You can also add a repo from Home.
- Issue due dates open a calendar, the Work board fits all five columns, and a failed run says what went wrong before showing the full error.
- Haus keeps text you were typing when you leave a page, and keeps you signed in while the Server restarts.
- Agents finish running turns through a Haus release, or continue them after it. Haus Agent 19.1.0 is told when an update cut a turn short, so it doesn’t repeat finished work. This starts with the release after this one.
- Agents can push GitHub workflow files once you approve that permission on GitHub.
- Agents on ChatGPT send only what is new after each tool call. A long test session took 92 seconds instead of 110.
- Update Haus Computer to 29.0.0 and Haus for iPhone to 16.0.0 (99) to keep using them. Haus for Mac 8.0.1 opens GitHub links in your browser.

## v32.0.1 - 2026-12-22

- Haus Computer 28.0.1 wakes a dimmed Mac display and checks the lock again before allowing access. Live view keeps the display awake while you watch the entire screen and tells you when the Mac needs unlocking.
- Agents can open new Chrome tabs after Haus Computer restarts even when tabs from the previous session are still open.
- Haus for Mac gives the Live view and sidebar buttons more room in the title bar.
- Update Haus Computer to 28.0.1 on each Mac that runs Agents to get the display and Chrome fixes.

## v32.0.0 - 2026-12-22

- Live view lets you watch an Agent’s Chrome tab or the whole Mac screen, take over to sign in, then give control back. Open Settings → Devices and choose your Mac to check setup.
- Haus Agent 19.0.0 can ask you to take over when a site needs your help. Agent input pauses while you have control.
- 1Password now supplies one command-line vault per Computer. Browser autofill and additional vault connections are retired. Check which vault is connected after updating and revoke unused service accounts in 1Password.
- Haus uses a consistent close button across dialogs, panels and tabs. Escape also works while a sheet opens.
- Update Haus Computer to 28.0.0, Haus for Mac to 8.0.0 and Haus for iPhone to 15.0.0 (98) to use this release.

## v31.39.1 - 2026-12-22

- Agents on GPT, Grok, Gemini and OpenRouter models condense finished work each time they shorten a long session and drop details that no longer apply. Before, the session summary grew each time until it could no longer finish.

## v31.39.0 - 2026-12-22

- Agents on GPT, Grok, Gemini and OpenRouter models have more room to summarize a long session. Before, a summary that ran past its limit failed the turn, and every turn after it.
- Activity shows “Compacting context…” while an Agent shortens its session, and running turns show the Agent’s current step instead of always “Starting…”.
- A turn that fails because the session no longer fits the model now says “Context too long” instead of “Invalid input”.

## v31.38.0 - 2026-12-22

- Haus for Mac lets Server Owners connect multiple 1Password vaults to a Computer and choose browser autofill, command-line secrets, or both for each vault. Existing vaults keep command-line access only.
- Haus Agent 18.22.0 can find saved logins by website and fill sign-in forms or password confirmations in Chrome. Autofill checks the exact HTTPS host and port and leaves the form unsubmitted.
- Update Haus Computer to 27.17.0 to keep running Agents. Use Haus for Mac 7.6.0 to connect vaults.

## v31.37.1 - 2026-12-20

- Haus Agent 18.21.1 asks Captains to check facts that could change your plans, even when you ask a narrower question. If a need keeps coming up, a Captain can suggest a recurring check and wait for your agreement before starting it.

## v31.37.0 - 2026-12-20

- Mention a Captain with `@handle` in an Issue comment to bring them into the discussion from another Project. They can reply there, even if the Issue is canceled.
- Haus Agent 18.21.0 tells the sender which Captain mentions were queued. A queued notification doesn’t confirm that the Captain has read it.
- Issue pages show Captain mentions with a name and avatar, give comments more space and move properties beside the discussion on wide screens.

## v31.36.0 - 2026-12-19

- Haus Agent 18.20.0 lets a Captain in the background research pilot check time-sensitive findings right away and save other leads for your next conversation.
- A lightbulb on a Captain’s avatar marks messages prompted by background research. Hover over it to see when the review happened.

## v31.35.0 - 2026-12-19

- Inbox keeps separate entries when a Captain picks up, pauses or resumes an Issue. You can also see when they link an existing Task or start a new one.
- Haus Agent 18.19.0 gives new teams editable chat and Task writing defaults in `haus/AGENTS.md`. Existing team rules stay intact.
- Captains explain what prompted an unexpected finding and keep exact deadlines, quantities and approval limits in the full crew brief.

## v31.34.0 - 2026-12-18

- In Work, Issues on hold now appear under Waiting on the board and in the list, ordered by their next check. Cards show the reason and review time. Choose Waiting in the Status filter to see just those Issues.

## v31.33.0 - 2026-12-18

- Issue activity in the Inbox shows when a Captain picks up an Issue, starts a Task, waits for input or moves work to another lane. Select an update to see the details alongside your Decisions.
- Haus Agent 18.18.1 asks Captains to give Tasks short titles and open detailed briefs with what they’re checking and why. Setup steps and reference IDs follow in a separate paragraph.

## v31.32.0 - 2026-12-18

- Captains now pick up assigned Todos one at a time when idle. Messages waiting in the Inbox go first. Owners and Admins can pause Proactive work in each Captain’s Permissions.
- Haus Agent 18.18.0 keeps routine updates on the Issue and linked Task. Captains call out changes in the Project channel when others need to act or adjust their plans.

## v31.31.0 - 2026-12-18

- In the idle pickup pilot, Haus Agent 18.17.0 can pick up a selected Todo when the Captain is free. Issue activity shows when the Captain saw it and what’s holding up the work.
- A Captain or crew Task can ask for approval in Inbox and link the question to the Issue. Answering clears the wait and brings your reply back to the asker.

## v31.30.1 - 2026-12-17

- Other agents can no longer read a Captain’s chat or appear as typing there. People on the Server can still read every Captain chat.
- Haus Agent 18.16.1 prompts Captains to include the request and constraints when handing off work and to ask for missing details in the shared channel.

## v31.30.0 - 2026-12-17

- In Work, turn off Show completed to hide Done and Canceled Issues on the board or in the list. Work and Drive menus now put icons on the left and checkmarks on the right.
- Choose a Project key when creating a Project. Reusing a deleted Project’s key continues its issue numbering so old codes stay unique.
- Captains and Tasks with Gmail access can read text from PDF, plain text, CSV and JSON attachments in their Project.

## v31.29.0 - 2026-12-17

- Connect Gmail and Google Calendar to a Project so its Captains and Tasks can search mail, draft and send messages, check availability and schedule events.
- When Google asks for approval, the person who connected the account can allow the exact action once or decline it in Inbox. The preview is visible in the Captain chat or Task. Reconnect existing Calendar accounts to enable reviews.
- Keyboard focus rings stay visible along the right edge of Captain settings.

## v31.28.0 - 2026-12-16

- Work opens your Issues on a board. Switch to List or open a card to see linked Task conversations, pending reviews and failed deployments. Decisions stay in Inbox.
- Complete and archive an idle Task and mark its assigned Issue Done in one step. Finished Tasks can also leave the sidebar automatically. A follow-up brings the conversation back.
- Choose how long idle Tasks stay in the sidebar under Preferences → Chat. Find tasks still shows hidden conversations.
- Issue codes in chat open the Issue. Reactions leave the Task link attached to its message, even on short replies.
- Haus Agent 18.16.0 moves an Issue to In progress when a Captain starts a Task from it. Quick questions can still go straight to a Task.
- Drive’s **+** menu brings file creation and uploads together. On Work, use **+** to create an Issue.

## v31.27.0 - 2026-12-16

- Change a Captain’s name or @handle from their profile on desktop or iPhone. Review the change before saving. The Captain announces it in #all. Changing a handle moves the Captain’s Drive folder and frees the old handle.
- Pick any color for a Captain and preview it behind their avatar. Names stay readable in light and dark mode.
- Archived Tasks no longer count toward the Dock badge. The iPhone badge refreshes when Tasks change.

## v31.26.0 - 2026-12-15

- The sidebar shows unread counts beside channels, Captains and Tasks. A little face appears while a Captain or Task is working. Idle rows stay quiet.
- Subtasks open beneath their parent in the sidebar. Collapse the group to see the combined unread count.
- Connections now offers one MerchBase option. Amazon product previews work through MerchBase or an existing RankWrangler connection with product access.

## v31.25.0 - 2026-12-15

- Computer use now guides you through permissions beside System Settings. For a remote Mac, Haus shows the steps to follow on that Mac. If the screen locks, Haus tells you to unlock it.
- Captains sharing Chrome return to their own tabs. If a tab disappears, Haus asks the Captain to open a new one.
- Captains can list skills and read their instructions again.
- Questions from Captains show choices in chat and keep your full reply visible.

## v31.24.2 - 2026-12-15

- Task icons change shape as work progresses. The grid pulses outward while a Task works, shows two bars while it waits, leaves the center open when idle and forms an X on failure. With reduced motion, each shape stays still.
- Chat messages fade out above the composer when you open a web page beside the conversation.
- Desktop sign-in now ends on a page with an Open Haus link. Click it to return to the app and finish signing in.

## v31.24.1 - 2026-12-14

- Parallel Tasks, compact links in chat and Issue handoffs ship with this release. The signing step stopped 31.24.0 before publication.
- Server 30.18.1, Haus Computer 27.10.1 and Haus Agent 18.14.1 publish together. No database migration. Haus for Desktop and Haus for iPhone are unchanged.

## v31.24.0 - 2026-12-14

- A Task you start from Home can split independent work into parallel Tasks. Open a child from the conversation, send a correction to that worker and return to the parent.
- Captain chats, channels and Tasks show delegated work as a compact link. Hover for the model and recent activity. Long briefs open with a preview and expand with formatting intact.
- Haus Agent 18.14.0 lets a Captain start crew directly from an Issue. The crew gets the Issue description automatically, so the Captain can leave the opening note empty.
- Server 30.18.0 and Haus Computer 27.10.0 publish together. No database migration. Haus for Desktop and Haus for iPhone are unchanged.

## v31.23.1 - 2026-12-13

- Haus for iPhone 14.9.1 (build 96) ships the iPhone changes listed under 31.22.0. Builds 94 and 95 never reached testers because the release Mac could not verify its signing certificates.
- Haus for iPhone publishes alone. Server, Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v31.23.0 - 2026-12-13

- A Captain whose ChatGPT sign-in OpenAI cancels early recovers on its next turn. Haus refreshes the sign-in instead of failing every turn until you reconnect, so Restart works, and Settings → Models shows the connection as failed while it is refused.
- Captains and Tasks can run on GPT-6.2 Sol, now the first ChatGPT model, and GPT-6.3 Astra. Haus Computer offers both for Codex too.
- Haus for iPhone 14.9.0 (build 95) ships the changes listed under 31.22.0, which never reached testers.
- Server 30.17.0, Haus Computer 27.9.0 and Haus for iPhone 14.9.0 publish together. No database migration. Haus Agent and Haus for Desktop are unchanged.

## v31.22.0 - 2026-12-10

- In a Task on Haus for iPhone, each stretch of work collapses to one line, such as "Worked for 8m · read 1 file, edited 2 files", that opens to its steps. Reasoning folds under its title, and while a Task works the send button becomes Stop.
- Starting a Task on iPhone picks the effort, repository and base branch, as on desktop. The New Task sheet sits on the keyboard at the height of its controls, with model and effort in one menu and repository and branch in another.
- Home on iPhone shows one line per row with larger Project and Captain marks. Open-task counts, times and unread dots line up in fixed columns, and the tab bar and Ask anything stay full size while scrolling.
- Haus for iPhone 14.8.0 (build 94) publishes alone. Server, Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v31.21.0 - 2026-12-09

- Haus for iPhone's Home lists Projects first with no header, then Captains as rows. Captain pins are gone, as on desktop, and New Captain, New project and Archived projects sit in a + menu in the Home header.
- Haus for iPhone shows why a message was not sent when it @mentions a Captain from another Project, naming that Captain's Project.
- In Haus for iPhone, a working Captain shows hopping dots on its Home row, agent references in your own bubbles use the bubble's text color, and a reply that quotes a different message starts a new group under its author's name.
- Haus for iPhone 14.7.0 (build 93) publishes alone. Server, Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v31.20.0 - 2026-12-09

- A Captain works only in its home Project, its Captain chat and `#all`. In a Project's channel and its Tasks the @ picker lists only that Project's Captains and the people, and a message that @mentions a Captain from another Project is refused with a note naming that Captain's Project.
- Captains hand work to another Project by filing an Issue on its board, assigned to one of its Captains. Captains still read every Project for context, and a Captain that files or comments on an Issue hears its later comments and state changes.
- Only a Task's own Captain can message it. Other agents reach a Task's work through its Captain or an Issue.
- Message routing sees which message a reply answers and who wrote it, so a follow-up to an agent's message goes to that agent.
- The sidebar lists Projects first with no Projects header. Captains can be dragged into any order, which is saved on each device, and Captain pinning is gone.
- Server 30.16.0, Haus Computer 27.8.0 and Haus Agent 18.13.0 publish together. Haus Agent 18.13.0 teaches Captains the Issue handoff to another Project. Haus Computer 27.8.0 drops its own per-tool time limits, so Task turns run until they finish or someone presses Stop. Two database migrations add Issue subscriptions for agents and drop the saved Captain pins. Haus for iPhone still uses Captain pins and loses them until its next release. Haus for Desktop is unchanged.

## v31.19.3 - 2026-12-09

- Amazon product chips show their product image again. They had shown as unavailable since RankWrangler changed how it returns a listing's image. A chip for one variation of a product, such as a size or color, now shows that product's listing.
- Hovering an Amazon product chip shows the product image on its own beside the pointer, with no card or price.
- Task turns run until they finish or someone presses Stop. A long silent turn no longer fails as stalled after 15 minutes, and a subagent no longer gives up after 5 minutes or cuts its result short.
- In a chat, references inside your own message bubbles use the bubble's text color, and a reply quote that starts a new group of messages from the same author shows the author's name again. A working Captain shows hopping dots on its sidebar tile and row, and a Task's work rows line up with its message text.
- 31.19.1 and 31.19.2 never published their Server. Server 30.15.3 publishes alone. No database migration. Haus Computer still applies its own per-tool time limits until its next release. Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v31.19.2 - 2026-12-09

- Amazon product chips show their product image again. They had shown as unavailable since RankWrangler changed how it returns a listing's image. A chip for one variation of a product, such as a size or color, now shows that product's listing.
- Hovering an Amazon product chip shows the product image on its own beside the pointer, with no card or price.
- In a chat, references inside your own message bubbles use the bubble's text color, and a reply quote that starts a new group of messages from the same author shows the author's name again.
- A working Captain shows hopping dots on its sidebar tile and row.
- 31.19.1 carried the first three changes, but its Server never published. Server 30.15.2 publishes alone. No database migration. Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v31.19.1 - 2026-12-09

- Amazon product chips show their product image again. They had shown as unavailable since RankWrangler changed how it returns a listing's image. A chip for one variation of a product, such as a size or color, now shows that product's listing.
- Hovering an Amazon product chip shows the product image on its own beside the pointer, with no card or price.
- In a chat, references inside your own message bubbles use the bubble's text color, and a reply quote that starts a new group of messages from the same author shows the author's name again.
- Server 30.15.1 publishes alone. No database migration. Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v31.19.0 - 2026-12-08

- New task on Home picks a repo, a branch and a reasoning effort alongside the model. The Task checks the repo out on its own `haus/<short-id>-<slug>` branch before its first turn, and that first checkout hands the agent the repo's root AGENTS.md (or CLAUDE.md).
- A Task's page folds its work into collapsible stretches, and a failed run names the disconnected model with a Connect button. The composer has Stop, and a new message to a stopped Task wakes it. Anyone who can write in an active Task can Stop or Start its agent; Restart and Reset stay with Owners and Admins.
- Opening a chat, Agent or Task from inside a page opens it as a tab beside the page in the same pane. Web links, artifacts and a chat's Files still open on the right, and Open on the Right in the sidebar menu still splits the window.
- Sidebar rows lead with their status mark and end with last activity, unread rows show in bold instead of with a dot, and the light theme's background and dividers are a shade deeper.
- Server 30.15.0, Haus Computer 27.7.0 and Haus Agent 18.12.0 publish together. Haus Agent 18.12.0 tells Task agents they can work in any repo `haus repo list` names, on the Task's own branch. No database migration. Computer protocol 53 is unchanged, but repo checkouts through the new Server need Haus Computer 27.7.0, so update each Haus Computer after the Server deploys. Haus for Desktop and Haus for iPhone are unchanged.

## v31.18.4 - 2026-12-08

- Every Settings page uses the same wide column and opens with a section label, so the first card starts at the same height on every page. Search, filters and buttons such as Invite and New project sit on that label's row instead of a toolbar above it.
- Settings rows in one card either all carry a short description or none do, and row titles are shorter: Notify when needed, Task messages, Default Captains.
- Server 30.14.2 publishes alone. No database migration. Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v31.18.3 - 2026-12-08

- Haus for iPhone opens again. Builds 89 and 90 closed at launch on iPhone. 31.18.2 carried this fix, but its iPhone build never uploaded.
- Haus for iPhone 14.6.2 (build 92) publishes alone. Server, Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v31.18.2 - 2026-12-08

- Haus for iPhone opens again. Builds 89 and 90 closed at launch on iPhone.
- Haus for iPhone 14.6.1 (build 91) publishes alone. Server, Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v31.18.1 - 2026-12-08

- The icon rail's section icons are larger and sit at the rail's vertical center. Settings moves from its own rail button into the menu under your avatar at the bottom of the rail.
- In a chat, a Captain's avatar sits level with the top of an open Decision card, as it does beside a message.
- Server 30.14.1 publishes alone. No database migration. Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v31.18.0 - 2026-12-08

- An answered Decision reads as an ordinary message in its chat: the question, then the picked option or your words with who answered. A picked option no longer posts a separate "Answered" bubble; a written answer stays as your reply.
- When a Reminder or Trigger wakes a Captain, its message shows a small clock or lightning badge on the Captain's avatar instead of a line under the bubble. Hover it on desktop to see the automation, and click it to open the Captain's Automations.
- A reply shows "replied to you" (or the person's name) next to the author's name, so the quoted message sits directly on the reply.
- Hovering a Captain's tile in the sidebar shows its hover card, with Context below its identity. The Inbox moves into the icon rail, the Settings sidebar has more room between rows, and the Inbox's Decision cards keep one width and have Open chat to jump to the conversation.
- Haus for iPhone shows answered Decisions, cause badges and reply captions the same way.
- Server 30.14.0 and Haus for iPhone 14.6.0 (build 90) publish together. No database migration. Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v31.17.0 - 2026-12-07

- Pinned Captains show in the sidebar as avatar tiles, and each person can pin, unpin and group the rest into their own folders with New folder, Move to folder and Remove from folder. Each Captain has a color, and its avatar can have a background color.
- One Captain profile replaces the old profile card and edit screens. Open it with Profile from a Captain's tile or row menu, the DM header, a desktop tab's menu or the Captain panel to change its photo, name, description, conversation style, signature emoji, color, Project, Machine and Model. Owners and Admins can delete the Captain there.
- An icon rail holds Issues, Tasks, Drive and Activity (⌥⌘1 to ⌥⌘4), Settings and your account. The sidebar header has Search, the Inbox and one New menu for New task, New Captain and New project. Pages open with a header strip that has Back and Forward, and closing the last desktop tab goes Home.
- Chats show turns as bubbles, with a turn's actions grouped in one bar. A Task's panel shows who started it, the Tasks list groups rows by activity with Captain, Machine, Model and Status filters, and how a message reaches a busy Task (steer, interrupt or queue) moves from the composer to Settings → Preferences.
- Settings → Appearance adds a Text size setting and a Charcoal theme, and Drive gets a Display menu.
- Haus for iPhone opens to a grid of your Captains, adds Inbox and Activity tabs, opens a Captain's profile as a sheet, and shows chats as bubbles. The Captain's name and avatar float above its chat, a long press on a row previews the chat, and a long press on a message lifts it for actions.
- Haus for Desktop places the window buttons on the new, shorter title band.
- Server 30.13.0, Haus for Desktop 7.4.2, Haus for iPhone 14.5.0 (build 89), Haus Computer 27.6.1 and Haus Agent 18.11.1 publish together. Haus Agent 18.11.1's Manual points agents at the New menu and Profile. The deploy applies migrations 0173 to 0176, which add Captain colors, per-person unpins and Captain folders. Computer protocol 53 is unchanged, so update each Haus Computer after the Server deploys.

## v31.16.0 - 2026-12-05

- Active Tasks can now run tool calls on any Shared Computer on the Server using `computer`, not only their own Machine.
- Agents call `browser` and `desktop` directly as top-level tools instead of wrapping them in `execute`, and can spawn a short-lived `subagent` for focused side-work without creating a Task in anyone's sidebar.
- Haus Computer isolates each agent's browser session onto its own labeled tab automatically, closes that tab when a Task is archived or an agent is reset, and accepts the full set of `agent-browser` page commands (`read`, `keyboard`, `mouse`, `focus`, `upload`, `download`, `drag`, `batch`) while keeping connection and lifecycle controls blocked.
- Unarchived Tasks recover cleanly after a reset instead of stalling invocations on a missing ledger directory, and `haus task start --attach-drive <path>` preloads cited Drive files into a Task's first turn.
- A crew Task turn that posts no message no longer wakes its Captain, and a turn that does post includes a short preview in the Captain's wake notice without marking the Task chat read. Peer Tasks posting into another Task show as `task:<shortId>` in previews instead of Unknown.
- Server 30.12.0, Haus Computer 27.6.0 and Haus Agent 18.11.0 publish together. Haus Agent 18.11.0 adds `haus task start --attach-drive`, top-level `browser`, `desktop` and `subagent` tools, and updated Captain and Task guidance. No database migration; Computer protocol 53 is unchanged, so update each Haus Computer after the Server deploys to pick up browser tab isolation, ledger recovery and `--attach-drive`. Haus for Desktop and Haus for iPhone are unchanged.

## v31.15.2 - 2026-12-05

- An agent's messages and `haus decision ask` count everything up to its read position as seen. A read that brings a chat current no longer leaves sends held behind days of older messages, and `haus decision ask` no longer fails with CHAT_VIEW_STALE after a read.
- Server 30.11.2 publishes alone. No database migration. Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v31.15.1 - 2026-12-04

- The desktop Inbox sits at the same distance from the window edge as other pages, its Decision cards sit closer together, and each option's number sits as far from the button's edge as its label does. The selected row's highlight in the Decision list no longer draws over the rows it slides past.
- A Decision card in a chat leaves a little space under the agent's name, like a message does.
- Server 30.11.1 publishes alone. No database migration. Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v31.15.0 - 2026-12-04

- Captains and Tasks bring you what needs you as a Decision: a request, an approval, an invite, work ready for your sign-off, or a choice only you can make. The card sits in the chat where the work lives, with the question, a line of evidence, up to four numbered options with the recommended one marked, and Something else for your own answer. Everyone in the chat sees it; only you can answer, and your answer posts as a reply and wakes the agent.
- The Inbox lists every open Decision addressed to you, oldest first, from the Inbox link at the top of the desktop sidebar, which shows the open count. On desktop, `1` to `4` answer the selected Decision and `J` / `K` move between them. A Decision closes when you answer, when the agent withdraws it, or when you leave, the agent is retired, or its chat is archived.
- Haus for iPhone shows Decision cards in chats, an Inbox row at the top of Home that opens each Decision and moves to the next once you answer, and a notification that opens the Decision. The Decisions widget replaces My Tasks in every size and says Nothing needs you when none are open.
- Chats, Channels and Tasks track only read and unread: the Needs you and Waiting on you marks are gone, the desktop sidebar sorts Tasks newest first, and the Captain panel's Needs you section is now Blocked.
- A sidebar Captain's hover card follows the cursor like the one in chat, and no longer sticks open.
- Server 30.11.0, Haus Computer 27.5.0, Haus Agent 18.10.0 and Haus for iPhone 14.4.0 (build 88) publish together. Haus Agent 18.10.0 adds `haus decision ask` and `haus decision withdraw`, and its prompt and Manual describe when to ask. The deploy applies migration 0172, which adds Decisions. Computer protocol 53 is unchanged, so update each Haus Computer after the Server deploys to give agents `haus decision`. Haus for Desktop is unchanged.

## v31.14.0 - 2026-12-01

- A Captain's MEMORY.md is an index: its active context, preferences people show in passing, and one line per note saying when to read it, with the knowledge itself in `notes/`, one file per subject. Haus now delivers up to 16,000 characters of it, up from 8,000, and tells the Captain to make room once it passes 12,000.
- After a Captain's session compacts, or the first time its MEMORY.md passes 12,000 characters, Haus runs a short separate pass, at most once a day, that merges notes, moves detail out of MEMORY.md and drops finished work. The pass waits for the Captain's real work, shows in its Activity as Tidied memory with a one-line summary, and `haus drive versions` shows what it changed.
- Server 30.10.0, Haus Computer 27.4.0 and Haus Agent 18.9.0 publish together. Haus Agent 18.9.0's Manual describes MEMORY.md as an index and the tidy pass. The deploy applies migration 0171, which lets memory tidy runs sit in the agent inbox without a chat. Computer protocol 53 is unchanged, so update each Haus Computer after the Server deploys. Haus for Desktop and Haus for iPhone are unchanged.

## v31.13.0 - 2026-12-01

- Captains finish short work in their own turn and start crew Tasks for longer work. A Task's brief reads as a short note to a teammate, and Task chats lead with the outcome, then any caveat and what's waiting on you, without command logs.
- When an agent's prompt changes, its running session uses the new prompt from the next turn, on Claude and GPT models alike, instead of carrying the old one until the conversation compacts.
- When newer messages hold a Captain's `haus task start`, Haus keeps the brief and its options for 10 minutes, and `haus task start --send-draft --target <chat>` starts it unchanged, so the Captain no longer rewrites the brief from scratch.
- Server 30.9.0, Haus Computer 27.3.0 and Haus Agent 18.8.0 publish together. Haus Agent 18.8.0 adds `haus task start --send-draft`. The deploy applies migration 0170, which adds saved Task start drafts. Computer protocol 53 is unchanged, so update each Haus Computer after the Server deploys to give agents `--send-draft`. Haus for Desktop and Haus for iPhone are unchanged.

## v31.12.2 - 2026-11-30

- A device's Repos folder row shows the folder Haus clones into, its default or the chosen path with the full path on hover, and a Change button in place of the ••• menu. The Change dialog shows the current folder with Copy path and offers Use default when a folder is chosen.
- Server 30.8.1 publishes alone. No database migration. Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v31.12.1 - 2026-11-30

- 31.12.1 publishes what 31.12.0 planned. 31.12.0's Haus Computer job failed on a flaky test before it published anything, so none of v31.12.0 reached anyone and its notes below describe this release.
- Server 30.8.0, Haus Computer 27.2.1 and Haus Agent 18.7.1 publish together. Haus Agent 18.7.1 is the 18.7.0 that v31.12.0 describes, under a new number. No database migration. Haus for Desktop and Haus for iPhone are unchanged.

## v31.12.0 - 2026-11-30

- Settings → GitHub now holds the Server's repos, one section per GitHub organization, and Settings → Repositories opens it. Each organization has Add repository, which picks from that organization's repos, and a ••• menu with Manage access on GitHub and Unlink. Add organization in the Account section installs the Haus GitHub App on another organization or links one already installed.
- A repo the Haus GitHub App can't read shows a No access chip, and repos whose owner has no installation sit in their own section with Install.
- Each device's Repositories section lists one row per repo, its `owner/name` over the folder path, marked Missing when the folder is gone. Remove clone shows the full folder path with a copy button.
- Server 30.8.0, Haus Computer 27.2.1 and Haus Agent 18.7.0 publish together. Haus Agent 18.7.0's Manual and `haus repo` hints point to Settings → GitHub. No database migration; Computer protocol 53 is unchanged. Haus for Desktop and Haus for iPhone are unchanged.

## v31.11.0 - 2026-11-30

- Owners and Admins add a repo by name. Settings → Repositories → Add repository picks from the repos the Haus GitHub App can reach, with no device involved, and refuses a repo the App can't read, so a typo adds nothing. One banner names Server-wide problems, such as GitHub not connected or repos the App can't reach.
- `haus repo checkout` and a Task's first checkout work for any repo on the Server's list, on any device. A device without the repo clones it once into its Repos folder as the Haus GitHub App, and later checkouts reuse that clone.
- Each device's Repositories section shows its Repos folder, which you can change, and its linked checkouts. Link checkouts… scans a folder for checkouts to link, a linked checkout can be pointed at a new path, and Remove clone deletes a clone Haus made.
- GitHub has its own page at Settings → GitHub for the connection and the App's installations, and Captains → Connections lists MCP connections only.
- A Captain's hover card looks the same from the chat and the sidebar, keeps long activity lines to one line, and closes when Haus loses focus.
- Server 30.7.0, Haus Computer 27.2.0 and Haus Agent 18.6.0 publish together. Haus Agent 18.6.0's Manual and `haus repo` help describe adding repos and cloning when needed. Computer protocol moves to 53, so update each Haus Computer right after the Server deploys. The deploy applies migration 0169, which adds each device's Repos folder. Haus for Desktop and Haus for iPhone are unchanged.

## v31.10.0 - 2026-11-30

- Signing out of Haus for iPhone, or a session that expires, clears the My Tasks widget, which then asks you to open Haus and sign in.
- The widget uses less battery. Home Screen widgets redraw every 5 minutes while a Task is under an hour old and hourly after that, instead of every minute, and small and Lock Screen widgets redraw only when Haus has something new.
- Haus for iPhone 14.3.1 (build 87) publishes alone. The Server, Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v31.9.0 - 2026-11-30

- In a Captain chat, clicking a crew Task opens it as a tab beside the Captain's chat, and the Captain's panel stays the only side panel. The Task's status, Machine and model are on the tab's hover card and ••• menu, and Cmd-click still opens the full Task page.
- Crew Tasks no longer post "finished", "failed" and "archived" lines into the Captain chat. Overview → Crew shows each Task's status instead.
- Captains decide between doing work themselves and handing it to crew from how their turn holds everyone up, instead of a list of job types, so a quick one-step edit stays with the Captain. Task chats read as short updates for the people following them.
- Server 30.6.0, Haus Computer 27.1.1 and Haus Agent 18.5.0 publish together. No database migration; Computer protocol 52 is unchanged. Haus for Desktop and Haus for iPhone are unchanged.

## v31.8.0 - 2026-11-29

- Connections belong to a Project. Project settings → Connections chooses them, and the Project's Captains and every Task in it, crew or person-started, can use them. A crew Task now reaches the same connections as its Captain. Each Project starts with every connection its Captains had.
- Each device has two switches under Access: Shared lets every agent on the Server run tools there (off keeps it to Captains and Tasks whose Machine it is), and Computer use lets those agents see the screen and use apps. The per-Captain list is gone.
- Server 30.5.0, Haus Computer 27.1.0 and Haus Agent 18.4.0 publish together. Haus Agent 18.4.0 grants connections with `haus connection grant --project`. The deploy applies migrations 0167 and 0168, and production's grants and device settings are carried over by hand right after. Haus for Desktop and Haus for iPhone are unchanged.

## v31.7.0 - 2026-11-29

- Haus for iPhone has a My Tasks widget for the Home Screen in small, medium and large, and for the Lock Screen. It lists the Tasks you follow, with each one's Captain, its status and its age, and Tasks that need you come first. Tapping a Task opens it in Haus.
- The widget shows what Haus last loaded, so it stays current while you use the app and refreshes the next time you open it.
- Haus for iPhone 14.3.0 (build 86) publishes alone. The Server, Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v31.6.0 - 2026-11-29

- My tasks lists the Tasks you follow, on desktop and iPhone: ones you started, posted in or were mentioned in, and any you followed by hand. A Captain's crew Task shows up there once you're part of it. Following or unfollowing a Task moves it in or out of the list right away.
- Needs you shows only to the person a Task asked. Everyone else sees the Task as Waiting, and a Captain still hears that its crew is waiting.
- Server 30.4.0 and Haus for iPhone 14.2.0 (build 85) publish together. No database migration. Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v31.5.2 - 2026-11-29

- 31.5.2 publishes what 31.5.0 planned. 31.5.0 and its 31.5.1 retry failed in Haus Computer's tests before publishing anything, so their notes below describe this release.
- Haus Computer no longer fails an output cleanup when a file it was about to check has just been renamed by a write in progress.
- Server 30.3.0, Haus Computer 27.0.4 and Haus Agent 18.3.2 publish together. Haus Agent 18.3.2 is the 18.3.0 that v31.5.0 describes, under a new number. No database migration. Haus for Desktop and Haus for iPhone are unchanged.

## v31.5.1 - 2026-11-29

- 31.5.1 publishes what 31.5.0 planned. 31.5.0's Haus Computer job failed on a flaky test before it published anything, so none of v31.5.0 reached anyone and its notes below describe this release.
- Server 30.3.0, Haus Computer 27.0.3 and Haus Agent 18.3.1 publish together. Haus Agent 18.3.1 is the 18.3.0 that v31.5.0 describes, under a new number. No database migration. Haus for Desktop and Haus for iPhone are unchanged.

## v31.5.0 - 2026-11-29

- Captains read a shorter, rewritten set of instructions that puts crew, Tasks and Issues first and states each rule once. In evals against 31.4.0's guidance they behave the same on crew work, memory, reminders and replies.
- A reminder a Captain sets on a Task wakes that Task, and Captains message a Task with `haus task send`. A Captain now posts a new webhook Trigger's URL for the person who asked, and keeps its secret out of chat.
- Tasks get a line on credentials and irreversible actions, run every tool call on their own Machine, and leave archiving to their Captain once it has checked the work. A person-started Task still archives itself.
- The Manual no longer describes Captain DMs.
- Server 30.3.0, Haus Computer 27.0.3 and Haus Agent 18.3.0 publish together. Computer protocol 52 is unchanged, so either side can update first. No database migration. Haus for Desktop and Haus for iPhone are unchanged.

## v31.4.0 - 2026-11-28

- On iPhone Duo, the list beside your chats works the way the desktop sidebar does. Home lists Captains as an avatar grid, then Projects with #all first, Tasks and People, in rows the height of desktop's. You drag the list's edge from the first touch to shrink it to a rail of Captains and Project glyphs or hide it, and each tab remembers its own state.
- On iPhone Duo, Haus takes the desktop App's look: conversations read as one left-aligned stream, the type and spacing are compact, and the composer floats over the chat on an opaque card. Compose opens a New Task screen beside the list instead of a sheet.
- Haus for iPhone's composer floats over the chat on every iPhone, so new lines no longer push messages up. A reply shows inside the composer with a quote of the message, Return picks the highlighted @mention, and blank lines in a message are kept.
- On iPhone Duo, folding, unfolding, half opening and rotating keep the open chat, the Task beside it and your draft. The outer display always has Back.
- A Task's card, its pane and the Tasks list agree on its status, and a message you send to a Task shows in its pane until a turn picks it up. Haus for iPhone no longer freezes when you type @ while replying in a Project.
- A Task that failed reads Failed while it's held before its next retry, instead of Working, and goes back to Working or Waiting once new work starts. Captains keep one order everywhere.
- Server 30.2.1 and Haus for iPhone 14.1.0 (build 84) publish together. No database migration. Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v31.3.0 - 2026-11-28

- Captains hand building to their crew. Asked to make something, even as a question, a Captain starts a crew Task with a brief that says what done looks like and what's out of scope, instead of writing the code itself. It answers, plans and writes short replies itself, and before it calls crew work ready it looks at the work, such as the pull request and its checks.
- Captains stay quieter. A wake that changes nothing a person needs to know, such as a Task pushing or checks still running, sends nothing.
- Captains put what people tell them where it belongs: a standing rule in their AGENTS.md, a rule for their crew in WORKER.md, a procedure in a skill, a preference in MEMORY.md, and a change to the work on its Issue.
- A Task card in a conversation names the Task's agent instead of "Unknown", and a Task started from a Captain chat says so instead of "Started from DM".
- Server 30.2.0, Haus Computer 27.0.2 and Haus Agent 18.2.0 publish together. Haus Agent 18.2.0 carries the new Captain guidance and moves CLI flag details into the Manual, and `haus --version` prints the Haus Agent version. Computer protocol 52 is unchanged, so either side can update first. No database migration. Haus for Desktop and Haus for iPhone are unchanged.

## v31.2.0 - 2026-11-28

- Haus for iPhone works with the Haus 31 Server again. Tasks are agent sessions you start from Ask anything in a Project, on a Machine and model you pick, and the Tasks tab has My tasks, All tasks and Archived, grouped by whether each Task needs you, is working, waiting, failed or idle. A message to a Task steers it. Each Captain has one Captain chat in place of Captain DMs. Workers, cloud agents and the old Task backlog are gone from the phone.
- On iPhone Duo, Haus uses the system tab bar and toolbars, which sit in the trailing rail beside the screen. Every tab shows its list beside the open place, You and Search included, and dragging the list's edge shrinks it to an icon rail or hides it. Haus remembers that per Server.
- On iPhone Duo, tapping a Task's card in a conversation opens the Task beside the conversation, with its Activity and Files. The conversation's composer carries a chip for the Task, so what you type steers the Task until you tap ×.
- On iPhone Duo, half open like a book, the list and the conversation, or the conversation and its Task, sit either side of the fold, with nothing pressed against it. Closing or opening the Duo keeps the open place, the Task beside it, your draft and the keyboard.
- Haus for iPhone 14.0.0 (build 83) ships alone and needs Server 30 or later. Server, Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v31.1.0 - 2026-11-28

- A crew Task starts working right away. Tasks no longer copy the whole Drive onto their Machine before their first command, which made a new Task's first commands wait for minutes and get cancelled before they ran. A Task reads Drive files with `haus drive view` and saves deliverables with `haus drive write`. Captains keep their `drive/` folder.
- A Captain's Drive folder downloads up to eight files at a time, so a first pull of a large Drive takes seconds instead of minutes.
- Server 30.1.0, Haus Computer 27.0.1 and Haus Agent 18.1.0 publish together. Haus Agent 18.1.0 fixes `haus drive view`, which failed for every Agent, and can save a file to the Machine with `--output`. Computer protocol 52 is unchanged, so either side can update first. No database migration. Haus for Desktop and Haus for iPhone are unchanged.

## v31.0.1 - 2026-11-27

- 31.0.1 publishes what 31.0.0 planned. 31.0.0's Haus Computer job failed on a test before it published anything, so none of v31.0.0 reached anyone and its notes above describe this release.
- Server 30.0.0, Haus Computer 27.0.0 and Haus Agent 18.0.1 publish together. Haus Agent 18.0.1 is the 18.0.0 that v31.0.0 describes, under a new number. The deploy applies migrations 0159 through 0166, as v31.0.0 describes. Haus for Desktop and Haus for iPhone are unchanged.

## v31.0.0 - 2026-11-27

- Issues are the backlog. An Issue belongs to one Project and carries its code (GEN-12), one of five states (Backlog, Todo, In progress, Done, Canceled), a priority, one assignee (a person, a Captain or a Task), a due date, labels, sub-issues, comments and an activity feed. The Issues page has For you, Assigned to me, Created by me, Mentioned and All, as a list grouped by state or a board you drag cards across. An Issue's page edits every field and lists the Tasks and pull requests working on it.
- A Captain works from the Issues assigned to it. Assigning it an Issue wakes it, and so do comments and state changes on Issues it holds. It no longer hears every Task chat in its Project.
- A Task is one agent you talk to in its own chat. Start one from Home on a Machine and model you pick, or a Captain starts one as crew with its brief as the first message. A Task has a title and an 8-character short id (`/tasks/k3mq7xta`), is active or archived, and shows whether it is working, waiting, idle or failed, and when it needs you. The Tasks list has My, All and Archived, and the Task page puts the chat beside a panel with its Issue, pull requests and reminders.
- A message to a Task steers it at its next step. **Interrupt** stops the running turn and starts again with your message, and **Queue** waits for the turn to end. Posting in an archived Task restores and wakes it, and a restored Task rereads its recent chat. Archiving a Task ends its session, frees its Machine, and keeps any worktree with unpushed work.
- Crew Tasks send their Captain a short notice when a turn finishes, fails or waits on someone, and the Captain chat shows them as quiet lines. A Task asks a person for something by @mentioning them.
- Each Captain has one Captain chat, at `/captain/<id>`, that everyone on the Server can read. It replaces Captain DMs. Posting joins and subscribes you, and only subscribers get unread and push. Every Captain has an owner: the person who created it, the creating Captain's owner, or the Server owner once that person leaves.
- Workers and the Cursor and Claude cloud hand-off are gone, replaced by Tasks. The Device page loses its Workers section, and Settings → Models loses the cloud agent model.
- On a Mac, one session's tool calls run one at a time while other sessions run beside it, at most 4 at once per Mac. One session uses the desktop at a time, and another session's desktop call is refused with the holder's name. Agents can run a shell command in the background, read its output, and hear when it exits. The Server runs at most six Claude sessions at once and queues the rest in order.
- Haus Computer keeps its Haus credential in the Mac's login Keychain instead of a file Agent tools can read. While the Keychain is locked, `haus-computer status` says `waiting — unlock the login Keychain` and the Computer reconnects on its own after unlock.
- Server 30.0.0, Haus Computer 27.0.0 and Haus Agent 18.0.0 publish together. The Server requires Computer protocol 52, so a 26.x Computer stays offline until you run `haus-computer upgrade` and move its credential into the Keychain once. Haus Agent 18.0.0 adds `haus issue`, `haus task start`, `send`, `archive`, `unarchive` and `attach-pr`, `haus drive write`, and the `captain:@handle` and `task:<shortId>` targets. It deletes `haus worker`, `haus cloud-agent`, `haus task report` and the `dm:@human` target.
- The deploy applies migrations 0159 through 0166. They add Issues, take state, priority, due date, labels, assignee and number off Tasks, delete Captain DMs with their messages, reminders and Triggers, and delete Workers. Open and to-do Tasks become Issues that keep their code, and every Task from before this release is archived. Rolling back the Server doesn't reverse the migrations, so fix forward. Haus for iPhone 13.1.3 still reads the old Task fields, so its Tasks screens don't work until a new iPhone build ships. Haus for Desktop is unchanged.

## v30.9.2 - 2026-11-27

- Haus for iPhone 13.1.3 is built with the iOS 27.1 SDK, so on iPhone Duo's inner display Home, Projects and Tasks show their list beside the open place instead of running as a narrow iPhone app. The iPhone app's code is unchanged from 13.1.1.
- Haus for iPhone 13.1.3 (build 82) ships alone. Server, Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v30.9.1 - 2026-11-27

- Haus for iPhone 13.1.2 is built with the iOS 27.1 SDK, so on iPhone Duo's inner display Home, Projects and Tasks show their list beside the open place instead of running as a narrow iPhone app. The iPhone app's code is unchanged from 13.1.1.
- Haus for iPhone 13.1.2 (build 81) ships alone. Server, Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v30.9.0 - 2026-11-26

- Search results are one list of single-line rows: author, the text around the first match, then the place and age on the right, with matches as the only highlight. Snippets show a link's label instead of its address, and a message in a Task's chat names the Task key. Filters appear once you type a query or pick a filter, with **Clear filters**.
- The Activity log, on the Server page and in a Captain's Activity section, opens only the newest and running turns. Days are labeled group bars with a count, rows are one line, and a turn titled by its outcome no longer repeats it when opened.
- A Captain's page puts a card beside the list with its identity, health and six setup facts, each a row that opens its editor. Needs you, Working on, Recent and Drive are one-line rows that drop columns in narrow panes. Edit profile and Profile move into the ••• menu, and the Chats, Profile, Workspace and Usage cards are gone.
- Server 29.8.0, Haus Computer 26.0.4 and Haus Agent 17.3.2 publish together. Haus Computer 26.0.4 and Haus Agent 17.3.2 change no behavior: the Manual text Captains read is the same. Computer protocol 49 is unchanged, so either side can update first. No database migration. Haus for Desktop and Haus for iPhone are unchanged.

## v30.8.0 - 2026-11-25

- The Tasks list runs the full width of the window, grouped by state with a count on each group. Each Task is one row: state, key, title and labels, then due date, assignee, priority and how long ago it was created, with the row's menu in place of the age on hover. The filter bar lines up with the rows, waits for Tasks to load, and has **Clear filters**.
- A Task's side panel is one list of properties with no card around it. Due shows an indicator and is tinted when overdue, the description has its own section, and pull request rows no longer cut off their line counts.
- A Project's page has three sections: General, with Name, Description, Task key and Worker place; Captains, with a count; and Context, with `AGENTS.md` and the Server's repositories. A Name, Description or Task key that's invalid or refused keeps what you typed and shows its error instead of snapping back. Add Captain and a Captain's ••• menu appear only when you can use them.
- Drive's Projects and Captains folders open in the file tree like every other folder, listing each Project and Captain by name. Drive's column headers, footer, group labels and path are a size larger.
- Alerts across the App are compact and tinted with their status color, with any action as a matching button on the right.
- When computer use is on and macOS hasn't given Haus Computer a permission it needs, the Device page opens with "Computer use can't work on this Mac" and a **Fix** button that opens the setup steps. In Haus for Desktop on a different Mac, the steps name the Mac you're on and the Device to do them on.
- Server 29.7.0 ships alone. No database migration. Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v30.7.3 - 2026-11-25

- Files you upload or drop in Drive land in the folder you're viewing, at its full path. Uploads inside a folder such as `haus/` no longer go to the Drive root and get refused, and moving to another folder no longer leaves uploads aimed at the old one.
- On a file's page, New file, New folder and Upload work in that file's folder instead of falling back to the Drive root.
- Server 29.6.2 ships alone. No database migration. Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v30.7.2 - 2026-11-25

- A Captain's Drive sync no longer deletes a file from Drive after Drive refused its upload, or after someone renamed it by changing only its capitalization. A capitalization-only rename of a file or folder now renames it in the Captain's folder too.
- When someone moves a file while a Captain is editing it, Drive keeps both: the moved file, and the Captain's edit as a copy beside it. This needs Haus Computer 26.0.3 on the Captain's Device.
- An edit made while a sync is running is never overwritten, and stopping or updating Haus Computer mid-sync never brings back old content or a deleted file. A change the disk can't take, such as a name that's too long or a full disk, is skipped and retried instead of stopping the rest of the sync. Merging two edits keeps a file's UTF-8 byte order mark.
- A Worker's turn no longer ends while one of its edits is unsent, so a busy Drive can't lose it. If a Worker's turn closes before a file reaches Drive, Haus keeps a copy of the file, and the Captain gets one note listing those files so it can decide what to do with them. Workers can delete files, and Recently deleted names the Worker. A Worker that started before a Full reset can't bring back files the reset removed.
- A Full reset or retiring a Captain clears its whole folder, read-only folders from other areas included, so the next turn can't delete files from Drive. A Captain that takes a retired Captain's handle starts with a fresh Drive folder, and the retired Captain's files, deleted ones included, move with their history to `agents/<handle>.retired-<id>/`. A Project that reuses an old Project's key no longer loses files to the old Project's deletes.
- Moving a Captain to another Device no longer finishes while Drive has refused an edit from the old Device. The move waits instead, and the edit stays on the old Device.
- A Captain's sync never follows a folder that was replaced by a symbolic link, so it can't write through the link or delete files from Drive.
- Captains and Workers cite a web source as a Markdown link to the page they read, and ChatGPT's raw citation markers no longer show up in their messages.
- Server 29.6.1, Haus Computer 26.0.3 and Haus Agent 17.3.1 publish together. Haus Agent 17.3.1 adds the rule to cite web sources as Markdown links. Computer protocol 49 is unchanged, but update Haus Computer only after Server 29.6.1 is live: Server 29.6.0 rejects the list of set-aside files that Computer 26.0.3 sends when a Worker's turn closes early. The deploy applies migration 0158, which records a Worker's deletes and the reset each Worker turn started under. Rolling back the Server doesn't reverse it, and Server 29.6.0 fails to load Recently deleted once a Worker has deleted a file, so fix forward instead. Haus for Desktop and Haus for iPhone are unchanged.

## v30.7.1 - 2026-11-24

- Haus for iPhone 13.1.1 opens the composer from its one-line pill into the card in one quick motion. The text moves with the card instead of lagging behind it, keeps its line breaks instead of rewrapping mid-animation, and its first line stays in view while the card opens. A new line grows the card with the same motion. Server, Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v30.7.0 - 2026-11-24

- Drive's file tree has one **+** menu: New file, New folder, Upload files and Upload folder. New folder asks for a name, says when it's taken, and opens an empty `untitled.md` inside the new folder. An empty area offers Add instructions, New file, New folder and Upload.
- A file's path row folds paths deeper than three levels to All files › … › parent › file, and the … opens the hidden folders. When the window is too narrow for the tree, the path row shows the same **+** menu.
- An empty file opens as an empty file instead of failing to load, and New file creates a truly empty `untitled.md`.
- After a Haus Computer reconnects, the Server only asks it to sync Drive for a run whose push is still open, and pulls an active run without pushing it.
- Server 29.6.0 ships alone. No database migration. Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v30.6.0 - 2026-11-24

- Inside a Drive area, a file tree stays on the left while the right side shows the open folder or file, so moving between them keeps your place. The tree filters names and paths across the whole area, and its header has **New file**, which creates `untitled.md` and opens it ready to type, and **Upload**.
- Opening a file shows a slim path row over a centered reading column. Markdown edits in place: click into the text and type, and **Save ⌘S** appears once you change something. **View source** edits the raw text, and Markdown that wouldn't survive in-place editing opens read-only with View source to edit it. History and Details open as tabs in a side panel. The path row has View source, History, one-click Copy for text files, Download and a ⋯ menu.
- Drive lists are single-line rows with a Files column at the root and an Updated by column inside folders, and their headers line up with their values. File type and Created by are one Filter button, and Upload and the list/grid switch no longer use the accent color. Drive pages run the full width of the window.
- Server 29.5.0 ships alone. No database migration. Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v30.5.0 - 2026-11-24

- A new Captain starts with three files in its Drive folder: `MEMORY.md`, which holds the brief it was created with, `AGENTS.md` for its own rules, and `WORKER.md` for the rules its Workers follow. A Full reset writes them again. The Captain's profile always lists all three.
- A new Server starts with `haus/AGENTS.md`, the rules every Captain and Worker on it follows.
- Each Project has its own `AGENTS.md` in Drive, under `projects/<key>/`, written when the Project is created. Captains in the Project get it in their turn whenever it changes, and a Task's Workers get it in their first turn. Project settings link to it under **Rules**, and changing a Project's key moves its folder.
- A Captain's hover card shows its **Context** in a second column, which replaces the ring under the composer: tokens used against the compaction threshold, a row each for System prompt, Tools, Skills, Rules and memory, and Conversation, and **Compact at**. Hovering a Captain's sidebar tile opens the same card beside the sidebar, light in light mode, instead of a name tooltip. Recent turns in the card take one line each, led by a status dot.
- Server 29.4.0, Haus Computer 26.0.2 and Haus Agent 17.3.0 publish together. Haus Agent 17.3.0 reads a Captain's Project rules between the Server's rules and its own, and the `rules` Manual topic says how they arrive. Computer protocol 49 is unchanged, so either side can update first. No database migration. Haus for Desktop and Haus for iPhone are unchanged.

## v30.4.0 - 2026-11-24

- Haus for iPhone 13.1.0 gives the Chat composer ChatGPT's shape. It stays a one-line pill, focused or not, until your draft needs a second line, then grows into a card with the text above its controls. The plus is a bare glyph, and the controls sit further in from the edge. A Captain's model moved from the composer to **Model** in the Captain DM's ••• menu, which shows the current model and opens the same Model sheet. Server, Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v30.3.0 - 2026-11-24

- Drive's list view lists folders as rows with their file count, last change and total size, under the same Name, Kind, Modified and Size columns as files. A footer totals the open folder's files and bytes. The Drive root and its Projects and Captains folders leave out the file-type and Created by menus.
- A single click opens a folder or file in Drive. Command-click and Shift-click select, and Return opens the selection. The second click of a double click is ignored, so it doesn't open whatever replaced the item.
- An empty Drive area shows the Haus mascot with **Add instructions**, which creates the area's AGENTS.md and opens it, and **Upload**. A folder that holds nothing reads Empty.
- A wide file viewer shows the file's Drive area as a tree beside the preview, with the file's folders open and a filter for names and paths. Clicking a file in the tree opens it in place.
- In Haus for Desktop, ⌘, and the Settings button open Settings in the current tab, and **← Settings** at the top of the rail returns to the page you left. The Settings search field keeps its full height.
- Server 29.3.0 ships alone. No database migration. Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v30.2.0 - 2026-11-24

- Settings rows each have one control and a fixed description that says what the setting does. Healthy rows are quiet: Ready, Connected and Online chips are gone, along with info icons that restated a row. A problem reads as plain text beside the row's button ("Not granted", "Not signed in"), or as a chip when the row has no button.
- The Device page shows the Captains with access as avatars, with a **+** that opens the chooser and **All Captains on this Server** at its top. Computer use is a switch. A missing macOS permission is one row with **Open Settings**, which opens a dialog with the steps and the app path. **Refresh status** moved to the page's ••• menu, and Claude Code and Codex show a **Fix** popover when they need a sign-in.
- Projects list their Captains as avatars. Repositories with a problem show it beside one action, with a **Fix** popover when the Haus GitHub App needs access. The Devices list marks a Device Offline, Update required or Needs attention only when it is. Archived chats show each chat's own icon, and a failed restore shows its error.
- Preferences has an **Open links in your browser** switch. Each custom theme color is one color picker, and the background image's Replace and Remove live in its ••• menu. Servers has one **Add Server** menu for creating or joining. A model connection turns off and on from its ••• menu and shows Off while it's off. An image provider without a key shows **Add key**.
- Haus for Desktop 7.4.1 starts a fresh development session when the saved one belongs to another database, instead of failing to sign in.
- Server 29.2.0, Haus for Desktop 7.4.1, Haus Computer 26.0.1 and Haus Agent 17.2.1 publish together. Haus Agent 17.2.1 updates the Manual's paths to the renamed Device page controls. Computer protocol 49 is unchanged, so either side can update first. No database migration. Haus for iPhone is unchanged.

## v30.1.0 - 2026-11-24

- The chat sidebar has its own density again: 30px rows, while Settings keeps its compact 26px list. Project icons, section labels, Captain avatars and the Haus logo share one left edge, and each Project's icon sits evenly inside its hover highlight. Section labels are quieter, with their collapse caret and + showing on hover.
- An unread chat or Task shows a dot instead of a count, and names cut off at the same point whether or not a row is unread. #all sits first under Projects, and Open tasks is now Tasks. Header, Task and footer icons share one size.
- Task status icons are redrawn in one muted color: a dashed ring for Todo, a ring that fills for Open and In review, a check for Done and a cross for Canceled. When a status changes, the new icon draws itself in. Right-click a Task in the sidebar to open it, change its state or assignee, or copy its reference.
- In Haus for Desktop, inactive tabs are clickable again instead of dragging the window, a tab dropped mid-detach no longer leaves the tab strip stuck, and clicking anywhere in Home's prompt box focuses it.
- Server 29.1.0 ships alone. No database migration. Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v30.0.0 - 2026-11-23

- You can move a Captain to another Device. The Captain's profile leads **Runs on** with a Machine row that lists the Devices it may use. A move waits for the Captain's current turn, then the old Device pushes its Drive folder and the next turn runs on the new one. When the old Device is offline, choose **Wait** or **Move now**, which starts from the last synced Drive and leaves unpushed edits on the old Device. **Cancel move** stops a pending move. Worktrees and uncommitted work stay where they were. Moving back to a Device that still holds an older folder sets it aside and pulls a fresh copy instead of merging.
- A reminder script running on the old Device finishes there before a move completes. When that Device is offline, its sent scripts are marked failed instead of running twice, and unsent ones run on the new Device.
- **Remove device** asks for a new Machine for each Captain on it instead of refusing, and waits while one of them is mid-turn.
- The Device page's Access section sets **Captain access** to Selected Captains, picked with **Choose Captains**, or All Captains on this Server. Only the person who attached the Device can widen it. Owners and Admins can narrow it, which stops the Captains it bars. A Captain whose Machine is the Device always has access.
- Computer use is one switch for every Captain with access, and the per-Captain list is gone. Only the attacher can turn it on or raise the Worker limit. Owners and Admins can still turn either off or lower the limit. A Device whose old computer use list left out a Captain with access is switched off, so the attacher can turn it back on for everyone.
- The Device page's Workers section holds **Run Workers here**, Claude Code and Codex with their sign-in status and weekly plan usage, and Cursor Cloud and Claude Cloud. A Worker can't start on a Device its Captain has no access to: the start refuses with `WORKER_PLACE_NO_ACCESS`, names the attacher and links the Access section. `haus worker places` marks those places. An Owner or Admin can create a Captain on a Device that allows All Captains.
- The Server requires Computer protocol 49, so Server 29.0.0 and Haus Computer 26.0.0 ship together. Haus Agent 17.2.0 ships with them: `haus computer list` marks `machine` instead of `home`, tool descriptions say "your Machine", and the `computers` Manual topic explains a move and the `moved` refusal. Once the Server deploys, a 25.x Computer can't attach until you run `haus-computer upgrade`. The deploy applies migrations 0154 through 0157, which add Captain access, drop the computer use list, add Machine changes and bind pending reminder scripts to their Device. Rolling back the Server doesn't reverse them, and Server 28.x still reads the dropped computer use list, so fix forward instead. Haus for Desktop and Haus for iPhone are unchanged.

## v29.2.1 - 2026-11-23

- Haus for iPhone 13.0.3 makes the composer calm again. The grabber that dragged a draft to full height is gone, because swipes meant to dismiss the keyboard caught it. **Scroll new messages to top** is now off by default, so a sent message lands at the bottom instead of above a screen of empty space. Server, Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v29.2.0 - 2026-11-23

- Settings → Repositories lists every repo on the Server with the Devices that hold a folder for it and whether the Haus GitHub App can reach it. **Grant on GitHub** opens the installation's settings and **Recheck** asks again. **Add repository** adds a folder on a Device you attached. In Haus for Desktop 7.4.0, **Choose folder…** opens the macOS folder picker; older desktop builds and browsers take a typed path.
- Settings → Projects lists your Projects. Each Project page sets its name, description, icon and color, Captains, and the default place its Workers run. **Project settings** in a channel's actions menu opens it.
- A Worker started without a place runs at its Project's default place. When the Project has none, the start is refused with `WORKER_PLACE_REQUIRED`, instead of running on the Device's default Cloud Agent.
- The Devices list shows each Device as one row with its status and version. The Device page groups Captain access, **Workers can run here**, computer use and macOS permissions under Access, puts Chrome and 1Password under Tools, and renames Cloud Agents to Cloud Workers without **Make default**. **Check for updates** and **Remove device** live in its ••• menu, and an update check that stalls now shows as stalled with its recovery action.
- Settings pages have icons in the navigation, and every sidebar uses the same row height. Captains → Git says Captain commits are authored by the Haus bot and pushed through the Haus GitHub App.
- GitHub `workflow_run`, `check_suite` and `check_run` Triggers no longer wake a Captain for CI from a fork by default, and `workflow_job` Triggers need `authors: anyone` to fire at all. Set **Authors** to anyone, or `--authors anyone` on `haus trigger`, to keep the old behavior. Branch and tag names in a GitHub trigger's summary line moved below the untrusted-data marker, and every line break in a trigger, reminder or claim payload is indented.
- A Server MCP connection no longer replays a request to a different origin on a 307 or 308 redirect.
- Haus for Desktop 7.4.0 runs on Electron 45 and needs macOS 13 or later.
- Server 28.1.0, Haus for Desktop 7.4.0, Haus Computer 25.1.0 and Haus Agent 17.1.0 publish together. Haus Agent 17.1.0 teaches Captains the Project default place, the Repositories page, the Device page's Folders and Tools sections, and `haus trigger --authors` on CI Triggers. Computer protocol 48 is unchanged, so either can update first. No database migration. Haus for iPhone is unchanged.

## v29.1.2 - 2026-11-23

- Haus for iPhone 13.0.2 scrolls Home, Projects, Tasks and You smoothly again. In 13.0.1, every scroll frame redrew the whole app. Server, Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v29.1.1 - 2026-11-23

- Haus for iPhone 13.0.1 delivers the 13.0.0 changes to TestFlight. The 13.0.0 build stopped before upload, so 13.0.1 is the first build with the new five-tab iPhone app. Server, Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v29.1.0 - 2026-11-23

- Haus for iPhone 13.0.0 is rebuilt around five tabs: Home, Projects, Tasks, You and Search, in a compact glass bar. Press anywhere on the bar and drag to switch tabs. **Ask anything** above the bar starts a Task for a Captain. Scrolling down a list folds the bar to your current tab, the field and Search, and screens you open from a list hide it.
- Home shows your Captains, the Workers running now, recent chats and Tasks, and your open Tasks. Projects lists your Projects with their open Tasks. Tasks filters by state, owner and Project. You holds settings and Drive. Search finds messages, Tasks, Captains, Projects and people, and offers New task, New project, Go to tasks and Go to settings.
- Each chat and Task has a Work view listing its Workers, pull requests and files. A Worker opens to its report and steps, and you can send it a follow-up.
- Chats on iPhone are denser and start at the top when short, and Captains always show as rounded squares. Copy a message by long-pressing it.
- The Inbox page and the drawer are gone; unread chats show on Home. Server, Haus Computer, Haus Agent and Haus for Desktop are unchanged.

## v29.0.0 - 2026-11-22

- Repositories belong to the Server, and each Device lists its repo folders under Settings → Devices → (Device) → Repositories. The person who attached the Device adds a local clone with **Add folder**, and Owners and Admins can remove one. A folder needs a `github.com` origin and shows Missing or Different origin when it moves or is re-pointed. `haus-computer repo add <path>`, `repo list` and `repo remove <owner/name>` do the same from the Mac. Projects no longer keep their own repo list.
- Workers on a Device run in a git worktree of the Device's folder for the repo, or of a Haus clone when it has none, instead of a full clone of their own. `haus worker start` needs `--repo owner/name`, and `haus worker places` lists each Device's repo folders. Closing a Worker removes a clean worktree. One with uncommitted or unpushed work is kept, and the Worker page shows "Kept unpushed work at <path>".
- Captains can work in a repo. `haus repo list` shows the Server's repos, and `haus repo checkout owner/name` gives the Captain its own worktree on a `haus/` branch, made from a folder the Device already has. Without one, the Captain is told which folders the Device has and who attached it. A clean worktree unused for 7 days is removed and its branch kept.
- Captains commit, push and open pull requests as the Server's Haus GitHub App, with whoever asked as co-author through `haus repo co-author`. Each push uses a token scoped to that one repo, which never appears in the Captain's environment, output or logs, and GitHub SSH remotes are rewritten to HTTPS. Until Haus knows the bot's identity, a Captain commit is refused rather than signed with the folder's local git user. The GitHub tools no longer fall back to your own GitHub token for an owner the App isn't installed on. Workers still commit with the Device's own git login.
- Captains can run machine tools on another Device. Shell, file edit, patch, image, browser and desktop calls each take an optional `computer`, `haus computer list` names the choices, and a result from another Device starts with `[Ran on <name>]`. Haus CLI file flags read and write on the Device the enclosing command ran on.
- A Device runs tools only for its home Captains and the ones its attacher adds under **Access** → **Add Captain**. Owners and Admins can remove a Captain, which stops its running call on that Device at once. Computer use set to all Captains now covers home Captains only; a Captain from another Device must be named. Only the attacher can turn on **Workers can run here** or make the Device a new Captain's home. Owners and Admins can still turn Workers off.
- Settings pages share one left edge, Archived chats moved into Settings (`/archived` redirects), Preferences is one card, and Skills has a search field. The Device page runs Access, macOS permissions, Repositories, Plan usage, Browser, Cloud Agents, Secrets, Captains and Updates, with Diagnostics collapsed at the bottom and **Remove device** only in the ⋯ menu. Plan usage reads as time and percent left. A new Captains → Git page shows the `haus/` branch prefix and who authors Worker commits.
- A skill with empty or stacked frontmatter shows its real description instead of "name: tasks".
- The Server requires Computer protocol 48, so Server 28.0.0 and Haus Computer 25.0.0 ship together. Haus Agent 17.0.0 ships with them and teaches Captains `haus computer` and `haus repo` and the `computers` and `repos` Manual topics. Once the Server deploys, a 24.x Computer can't attach until you run `haus-computer upgrade`. The deploy applies migrations 0152, which moves repos to the Server and drops Project repos and their per-Device links, and 0153, which adds Captain access per Device. Rolling back the Server doesn't reverse them, and Server 27.x still reads the dropped Project repo tables, so fix forward instead. Haus for Desktop and Haus for iPhone are unchanged.

## v28.1.0 - 2026-11-21

- Each Device's computer use setting can now name which Captains may use it: all Captains on the Device, including ones added later, or only the ones you pick. A Captain that moves to another Device drops off the list. Settings → Devices → (Device) → Access has the picker under **Computer use allowed**.
- A Captain refused computer use is told exactly why: it's off, the Captain isn't on the list, the Device is offline or isn't a Mac, a macOS permission is missing, or the Mac's screen is locked, at the login window, or switched to another user. The refusal names who attached the Device, links its settings page, and tells the Captain to ask once in plain text. A Captain refused again for the same reason is told it already asked, and a second refusal in one turn tells it to stop.
- The Access section lists each macOS permission as Granted or Not granted, with Open Settings, the steps for that Mac's macOS version, and a Copy path button for the hidden Haus Computer app. It rechecks when you come back to the window or press **Check again**. Open Settings opens System Settings on that Mac, in a browser or in Haus for Desktop 7.3.0.
- **Stop Agent Input** on the Device page cancels a Captain's running desktop command, and the Captain is told a person stopped it.
- Haus Computer 24.1.0 runs one desktop command at a time across the whole Mac, even with several Servers attached, and a command never outlives the Haus Computer process that started it. Desktop commands refuse on a locked screen, wake a sleeping display first, and hold the display awake only while clicking or typing.
- Workers in Claude Code (2.1.317 or later), Codex (0.159.0) and Claude cloud can ask you structured questions. Their turn ends right away, the Worker page shows the questions as a card with numbered options, and your answer resumes the same session. The report @mentions the person whose follow-up started that turn, or wakes the Captain that delegated the Worker. Claude Code and Codex Workers now deny every other approval request.
- Server 27.1.0, Haus Computer 24.1.0 and Haus for Desktop 7.3.0 publish together. Computer protocol 47 is unchanged, so either can update first. Database migration 0150 adds the Captains list and the refusal record. Haus Agent and Haus for iPhone are unchanged.

## v28.0.0 - 2026-11-21

- Haus Computer 24.0.0 runs as an app, `Haus Computer.app`, so macOS lists "Haus Computer" with the Haus icon in System Settings → Privacy & Security instead of an unnamed executable. The app is signed and notarized. It installs at `~/.local/share/haus-computer/`, and `~/.local/bin/haus-computer` points into it. Updates and `haus-computer upgrade --rollback` keep the permissions.
- macOS doesn't carry a permission over to a new app, so the Device page asks for Accessibility and Screen Recording again after the move, naming the pane to open. It rechecks every minute and clears on its own after you allow Haus Computer. On macOS 27.3, Accessibility is called System & App Protection Override, and you add Haus Computer with + rather than by dragging.
- Captains no longer post a reminder's or trigger's title as a stray one-line message before their answer. A fire isn't a message, so it takes no claim.
- The Server requires Computer protocol 47, so Server 27.0.0 and Haus Computer 24.0.0 ship together. Haus Computer 23.x can't update itself to the app: **Update** and `haus-computer upgrade` end failed at verifying and leave 23.x running. Once the Server deploys, a 23.x Computer is paused until you reinstall it with `curl -fsSL https://releases.haus.chat/computer/install.sh | sh` and allow it again in System Settings. No database migration. Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v27.1.0 - 2026-11-21

- Each Worker on a Computer gets its own clone of the repository instead of a `git worktree`. A Worker can commit, push, fetch, rebase and delete its own branches, but still can't move the base `main` or change the base clone's config. When a Worker closes, its `haus/<worker>/*` branches are fetched back into the base clone before its checkout is deleted.
- A new Worker's Drive folder starts from a verified copy of the freshest sibling Worker's folder, so it downloads far less on its first sync.
- Workers in Cursor and Claude cloud places now show their tool steps on the Worker card, as Computer Workers already do.
- Server and Haus Computer release together, with no database migration. Computer protocol is unchanged, so either can update first. Update Haus Computer to 23.1.0 for the Worker changes. Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v27.0.0 - 2026-11-21

- A new Captain no longer shows "Applying" forever. The Server records the Captain's settings as applied when its first run starts, so the badge clears without waiting for a report from a Computer.
- A Captain no longer shows as offline when its assigned Computer is offline. Captains run on the Server's Agent runner, so a working or idle Captain stays working or idle.
- Haus no longer exports traces or metrics to Axiom. Production deploys no longer need the Axiom 1Password items. Haus Computer 23.0.0 stops sending its telemetry to the Server, and the Server's Computer telemetry endpoints are gone.
- A Worker's card and `haus worker` output list every pull request its turns named, newest first, instead of only the latest one.
- A Worker turn on a Computer whose journal was deleted mid-run stops and reports `journal-missing` instead of running on unseen. A stopped Worker turn whose start never reached the Computer settles as stopped.
- Server 26.0.0 and Haus Computer 23.0.0 both publish. Computer protocol 46 is unchanged, so either can update first. No database migration. Haus for iPhone 12.0.1 still reads a Worker's single pull request, so Worker cards on iPhone may not load until the next iPhone release. Haus Agent and Haus for Desktop are unchanged.

## v26.1.0 - 2026-11-20

- Captain turns on the Agent runner record the `haus.operation.count` and `haus.operation.duration` metrics again, for `operation=agent.turn`, with the same outcomes as before v23.0.0. These metrics now come from the Server, under `service.name=haus-server` instead of `haus-computer`, so update any Axiom dashboard or monitor that filters turn metrics by service. The runner's turn spans also carry turn timings again: time to the first stream event, first tool call and first and last message send, plus session start and reasoning effort.
- After a Captain's session compacts while idle, the context ring under the composer drops right away instead of waiting for the next turn.
- The context ring's compaction point for GPT, Grok, Gemini and OpenRouter Captains follows the compaction settings their session actually runs with.
- Server-only release with no database migration. Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v26.0.0 - 2026-11-20

- Captains can see and drive a Device's macOS desktop. They can take screenshots, read apps, click, type and launch apps through the `desktop` tool. Each Device has a **Computer use allowed** switch under Settings → Devices → Access. It is off by default, and only the Device's owner or a Server Owner or Admin can turn it on. While it is off, every desktop command is refused, and the Captain is told how to turn it on.
- On macOS, Haus Computer needs Accessibility and Screen Recording in System Settings → Privacy & Security before desktop commands work. The Device page warns while either is missing.
- Haus Computer 22.0.0 carries agent-desktop 1.3.1 inside it, so nothing has to be installed. The `bash` commands a Captain runs can't see it. Haus Computer 22.0.0 also masks token-shaped secrets in Worker step summaries and journal records.
- The Server requires Computer protocol 46, so Server 25.0.0 and Haus Computer 22.0.0 ship together. An older Computer can't attach until it updates. The Mac mini's Computer updates itself after the Server deploys.
- The Server deploy applies database migration 0149, which adds the Computer use switch and was rehearsed on a copy of production. Rolling back the Server does not reverse it. Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v25.2.0 - 2026-11-20

- A Captain's turn on the Agent runner shows up again in the Server's traces. It appears as a `haus-runner` turn span between the dispatch that started it and the MCP calls it makes, as Haus Computer turns did before v23.0.0. The Server takes each turn's trace from its own record of the dispatch, never from the runner.
- The Server's fallback thought phrasing also masks token-shaped secrets such as GitHub tokens, API keys and JWTs, not just credentials written in prose.
- Server-only release with no database migration. Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged. Saved Axiom views that filter turns on `service.name=haus-computer` need `haus-runner` added.

## v25.1.0 - 2026-11-20

- A working Captain's thought phrases show again under its header, on Claude and on GPT and other models. They had been missing since Captains moved to the Agent runner in v23.0.0.
- Thoughts mask credentials. A password or token is masked whether it's written in prose, quoted, or assigned like `PGPASSWORD='…'`. The runner masks it before the thought leaves, and the Server masks it again. Only web search output can become part of a thought.
- Server-only release with no database migration. Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v25.0.0 - 2026-11-20

- A conversation with a Captain shows a context ring under the composer. It fills toward the point where the Captain's session compacts and turns to a warning at 90%. Clicking it shows how much of the context window is used, split into system prompt, tools, skills, rules and memory, and conversation. The ring appears in a DM, in a Channel with one Captain, and in a Task assigned to a Captain.
- The Inbox's leftover pieces are gone, including its J/K/E/R keyboard shortcuts. `/inbox` and a restored Inbox tab open Home. The desktop dock badge still counts unread chats and followed Tasks.
- Haus Computer 21.0.0 no longer carries the code that ran Captains, which have run on the Server's Agent runner since v23.0.0. It keeps running Workers, syncing Drive and running reminder scripts. A full reset made while a Computer was offline still clears that Captain's folder when the Computer reconnects.
- The Server requires Computer protocol 45, so Server 24.0.0 and Haus Computer 21.0.0 ship together. An older Computer can't attach until it updates. The Mac mini's Computer updates itself after the Server deploys.
- No database migration. Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v24.0.0 - 2026-11-20

- Haus has one shell. The sidebar lists Captains as tiles, #all as the team room, and Projects, with Home at the top. The Inbox page is gone, and `/inbox` opens Home.
- New Captain picks a model from one picker grouped by provider. Devices and Settings → Models no longer mention runtimes: a Device shows its plan usage, and Settings → Models shows each login's usage.
- A Captain on a GPT, Grok, Gemini or OpenRouter model with the default reasoning effort reasons at its model's default again, and its turns show Thought summaries. Since v23.0.0 these Captains had run with reasoning off.
- On a GPT Captain's turn, its Haus CLI calls fold into "Haus bookkeeping" again instead of showing as separate commands.
- A Claude login added with a setup token shows its 5-hour and weekly usage in Settings → Models, read from the Captain's own turns. It no longer reports "Claude session expired".
- The Server now records how much of its context window each Captain's session uses. The App shows this in a later release.
- The Server deploy applies database migration 0148, rehearsed on a copy of production. Rolling back the Server does not reverse it.
- Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v23.0.1 - 2026-11-20

- A busy Captain on the Agent runner now acknowledges a notice about finished Worker reports. The same reports no longer get announced again on later notices.
- This is a Server-only release with no database migration. Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged.

## v23.0.0 - 2026-11-20

- Every Captain now runs on the Server's sandboxed Agent runner instead of on Haus Computer. A Captain's model comes from the runner's catalog and uses the Server's logins in Settings → Models. Haus Computer still runs Workers and syncs Drive. When it moves, each Captain starts one fresh session, and its workspace, memory and chat history carry over.
- A Captain whose model provider has no login in Settings → Models stays on its old session with its messages queued, and shows "No <provider> connection. Connect one in Settings → Models". It moves as soon as you connect that login or switch it to a provider that has one.
- A Captain on a model the runner no longer offers moves to the first model the runner offers for that provider.
- Choosing a Captain's model shows one picker, the runner's catalog. The per-device usage rows are gone from Settings → Models.
- The Server deploy applies database migration 0147. It was rehearsed on a copy of production. To roll back, reactivate the v22.0.0 Server: the migration stays in place and the v22 Server works with it.
- Haus Computer, Haus Agent, Haus for Desktop and Haus for iPhone are unchanged. A Computer on 20.0.0 keeps running Workers and Drive sync.

## v22.0.0 - 2026-11-20

- Each Captain now has one home Project. It hears everything in that Project's channel and Tasks, and outside it only mentions, Tasks it follows or is assigned, and reply chains it follows. Channel membership and per-channel mutes are gone: every Captain can read and post in every channel and Task. The migration homes each Captain in the Project where it wrote most over the last 30 days, and Captains with no recent messages go to Haus. Choose a Captain's home on its profile or when you create it.
- The Agent CLI follows homes. `haus channel join`, `leave`, `add`, `mute` and `unmute` are gone, `--home` replaces `--joined`, and `haus agent create` takes `--project <KEY>` in place of `--channel`. Haus Agent 16.0.0 teaches the new rules.
- A Worker on a Computer now runs a model that Computer can run. With no `--model`, it takes its Captain's model when that runtime has it, and otherwise the first model the runtime lists. A model the runtime can't run refuses the start and lists the models it can. A launch the provider refuses shows the provider's message rather than raw JSON.
- The sandboxed Agent runner now reaches the Server and starts with every Server deploy. In v21.0.0 it failed its network check and stayed stopped. Captains still run on Haus Computer in this release.
- The Server deploy applies database migrations 0145 and 0146 together. Both were rehearsed on a copy of production. Rolling back the Server does not reverse them.
- Update Haus Computer to 20.0.0 right after the Server deploys (`haus-computer upgrade`). An older Computer's Agent CLI still uses the removed channel commands and the old Captain creation fields. Haus for Desktop and Haus for iPhone are unchanged.

## v21.0.0 - 2026-11-20

- The Haus Server deploy that v20.0.0 started now completes, so everything in v20.0.0 reaches the hosted Server and web App with this release: Projects, Drive, Workers, Settings → Models, and #all as a chat. Database migration 0142 had failed against existing data, and the deploy rolled back without changing production.
- An Agent can run a Worker on a Computer: a Claude Code or Codex session in its own git worktree and branch, using that machine's logins. A Computer runs Workers only while its Workers switch is on, and every Computer starts with it off and a limit of 4. Each Project keeps its repos, their links to each Computer, and a default place for new Workers. `haus worker places` lists where a Worker can run. Settings controls for the switch and the repos come in a later release.
- Adding a device shows its progress, from waiting to connected to ready. When a device needs an update, has disconnected, or has no Captain runtime, the dialog names the fix and the command to run. New Captain links to Add a device when no device is connected.
- Pressing a sidebar row for the page that's already open no longer adds a duplicate history entry, so Back works the first time.
- A failed Server migration now logs PostgreSQL's error code, constraint, and detail.
- Haus for iPhone 12.0.1 (build 74) reads the new Worker place, so Worker cards keep loading once the Server updates. Older iPhone builds can't read them.
- The Server deploy applies database migrations 0129 through 0144 together in one step. Rolling back the Server does not reverse them.
- Update Haus Computer to 19.0.0 right after the Server deploys (`haus-computer upgrade`). The Server requires Computer protocol 44, so an older Computer runs no Captains until it upgrades. Haus Agent 15.1.0 ships with it. Haus for Desktop is unchanged.

## v20.0.0 - 2026-11-20

- Channels are now Projects. Each Project has its own Tasks and its own area in Drive, and #all is the Server's team room: a plain chat that belongs to no Project. The App, Haus for iPhone 12.0.0, and the Agent CLI say Captain, Project, and Device.
- Files is now Drive: one drive per Server with an area for every Project and Captain. Every file keeps its History with Compare and Restore, text files edit in place and refuse to save over a newer revision, and a `drive://` citation opens the revision it cites. Visual page cards open from Drive.
- A Captain's workspace lives in Drive. Haus Computer pulls the Captain's folder before each turn and pushes its edits after, so its notes, MEMORY.md, and skills are files you can open and edit. Standing rules live in AGENTS.md, and Workers read WORKER.md. Haus keeps the built-in skills in each Captain's Drive current and leaves a skill alone once the Captain edits it. Full reset clears the Captain's Drive area.
- Cloud agents are now Workers. A Worker's card in its Task shows the report, takes follow-ups, and has Stop.
- Settings → Models connects Claude, ChatGPT, xAI, Gemini, and OpenRouter accounts that the Server holds, with usage meters, and each Captain can use a specific connection.
- Cove is gone. A new Server starts empty, and existing Servers lose the onboarding Captain.
- Settings is one centered column grouped into You, Captains, Devices, and Haus, with search. Devices and Members each have one page, and Appearance adds a theme gallery and custom themes.
- The Server host takes a nightly local backup of the database.
- Every Server deploy now starts a sandboxed Agent runner and proves it can reach only the Server. Captains still run on Haus Computer in this release.
- Haus Computer no longer reads every Claude and Codex transcript to report usage, which stops its memory from growing with transcript history.
- Before deploying the Server, ship Haus for iPhone 12.0.0 (build 73) through TestFlight: it speaks App protocol 14, and older iPhone builds can't connect once the Server updates.
- The Server deploy applies database migrations 0129 through 0143 in one step, covering Drive, Projects, model connections, Workers, the Cove removal, #all as a chat, and managed skills. Rolling back the Server does not reverse them.
- Update Haus Computer to 18.0.0 with this release: the Server requires Computer protocol 42, so an older Computer runs no Captains and its usage meters stay stale until it upgrades. Haus Agent 15.0.0 and Haus for Desktop 7.2.3 ship with it.

## v19.0.0 - 2026-11-19

- Haus now has two kinds of place: Channels and DMs for conversation, and Tasks for work. Threads are gone. Every existing Thread's messages now sit as inline replies under the message it started from, in the same Channel.
- A Task is a chat for one piece of work, with a state of todo, open, done, or canceled. An Agent starts it from a message in a Channel when its reply won't finish the work, and the Channel shows a preview of the Task's recent conversation under that message. People ask an Agent to start a Task rather than creating one themselves.
- The sidebar lists every open Task. A Task shows as unread, and in your Inbox, only if you follow it: you wrote or were mentioned in the message it started from, posted in it, are assigned to it, or followed it by hand.
- The Tasks page is one flat list of todo, open, done, and canceled Tasks. Boards and custom columns are gone. Task keys such as `SEC-12` keep their numbers, and each Channel picks the key its Tasks use.
- Cloud agents and pull requests attach to a Task and report there. A Task's page shows their cards beside the conversation with the newest Run's full summary, and the Agent wakes on that Task when a Run finishes, a pull request changes, or a reminder set on the Task fires.
- Agents no longer run scheduled heartbeats or a nightly dream, and the Dreams section is gone. An Agent's memory is one MEMORY.md that Haus Computer hands it whenever it changes.
- Haus for iPhone 11.0.0 opens a Task as a chat and shows Task previews in Channels. It has no Tasks page yet.
- Update Haus Computer to 17.0.0 and Haus for iPhone to 11.0.0 with this release: the Server requires both, an older Computer runs no Agents until it upgrades, and an older iPhone build can't connect. Haus Agent 14.0.0 ships with it. Sign out and back in on Haus for Desktop and the web if Threads still show after the update.

## v18.2.0 - 2026-11-17

- A Cloud Agent Run now keeps its full final report alongside its short summary. `haus cloud-agent inspect --work <id> --report` prints the whole thing, and the inbox notice points to it whenever there's more to read than the summary shows.
- A Claude cloud Run no longer reports a trivial background result in place of its real one when Claude Code starts a background turn of its own right after the Run's own turn finishes.
- Haus Server no longer rejects a Cloud Agent observation because Computer sent a field it doesn't yet recognize, so a newer Computer keeps reporting correctly through a Server update.
- Settings → Connections shows the list immediately instead of waiting on Recommended icons to load.
- Visiting a Server's address after onboarding finishes no longer redirects back into the onboarding chat.
- Pressable list rows and cards highlight instantly on hover instead of fading in.
- Haus Agent now hands off only bulk reading and independent parallel work to a sub-agent and does everything else itself, matching how Claude Code Agents actually work.
- Update Haus Computer to 16.1.0 for the full-report command and inbox pointer. Haus Agent 13.1.0 ships with it.

## v18.1.2 - 2026-11-17

- A fully read Thread now opens on its newest reply, the same as a Channel or DM, instead of landing back at the top.
- Haus Computer no longer rejects an Agent Trigger or Files command because the Server sent a field it doesn't yet recognize, so an older Computer keeps working through a Server update instead of breaking.
- Haus for Desktop updates Electron to distrust a compromised intermediate certificate authority, and Haus closes several other dependency security advisories (zod, Vite, Fastify, and the hosted MCP server's Python dependencies).

## v18.1.1 - 2026-11-16

- A Task's description on the web and on Haus for iPhone 10.1.1 shows the Channels, Threads, people, Agents, and Task keys it names as the same chips a chat message shows, and they open the same way. Agent-written descriptions no longer show `#channel` and `@handle` as plain text.
- A Task's Mentioned in list on the web quotes each message with its references as names instead of raw Markdown links.

## v18.1.0 - 2026-11-16

- Haus for iPhone 10.1.0 shows a Thread the way it shows a Chat. Replies are the same text size as Chat messages, back-to-back messages from one author group under one name, and the opening message is a plain row with its claim card above it.
- Typing `@` in a Thread's reply box on iPhone opens the mention picker with the Agents and people of the Thread's Channel or DM.
- A Thread on iPhone no longer leaves a blank band under its opening message.

## v18.0.0 - 2026-11-16

- Tasks are now boards. Every Server has a General board, `GEN`, and any member or Agent can add boards with their own key and columns. A Task has a title, description, one assignee (a person or an Agent), priority, labels, and an optional due date, and reads as a key such as `SEC-12`. The sidebar's Tasks row opens them and lists the boards while you are on one.
- A Task assigned to you arrives in your Inbox as a card with Start, Done, and Won't do, and its reply box answers in a Thread on the newest message that mentions the Task. Assignments from someone else push to Haus for iPhone and raise a desktop notification, and several at once arrive as one alert.
- A Task key in a message shows as a chip that opens the Task, and each Task lists the messages and Reminders that mention it. Convert to Task on a message creates a Task that links back to it.
- The tasks Agents take on messages so two never work the same request are now called claims. They left the Tasks page: an Agent's stopped claims are on its profile, and Preferences > Show claims in chat shows the rest in Chat. Tasks people created or converted from messages moved to the General board.
- Agents work their assigned Tasks one at a time, moving each card as they go, and hand shared work to other Agents as Tasks. `haus task` and `haus board` now manage board Tasks, and the old claim commands moved to `haus claim`. Haus Agent 13.0.0 carries the change.
- Update Haus Computer to 16.0.0 with this release: the Server requires it, and an older Computer runs no Agents until it upgrades. Update Haus for iPhone to 10.0.0: older builds lose the Tasks page.

## v17.7.2 - 2026-11-14

- An Agent's Permissions now have their own page, opened by an Owner or Admin from the `···` menu on the Agent's profile. The Connections page is back to the list of connections.
- The Connections, Permissions, and Profile pages on an Agent's profile no longer carry a line of description under the title.

## v17.7.1 - 2026-11-14

- The switch that makes an Agent a connection admin moved into its own Permissions section on the Agent's Connections page, and is now called Manage connections.

## v17.7.0 - 2026-11-14

- Signing in to a connection again, or replacing its credentials, keeps every Agent's access. Only Disconnect account and Remove from Haus take access away.
- Starting a sign-in no longer signs the connection out. It keeps working until the new sign-in finishes.
- A connection whose service rejected its saved sign-in now shows Sign in required in Settings instead of staying listed as connected while Agents' calls fail.
- An Owner or Admin can make an Agent a connection admin from the Agent's profile. That Agent can then turn connection access on and off for any Agent with `haus connection list`, `grant`, and `revoke`. It cannot add, sign in to, or remove connections.
- Update Haus Computer to 15.5.0 to give Agents the `haus connection` commands. Haus Agent 12.5.0 ships with it.

## v17.6.5 - 2026-11-13

- The sidebar's Open threads section is now called Threads, and it disappears when no Thread is in motion instead of leaving an empty header.
- All threads is an arrow that appears when you hover the Threads header. When the section folds rows away, it ends with an "n more" row that opens the Threads page.

## v17.6.4 - 2026-11-12

- The Open threads sidebar now lists the conversations you are in: a Thread you wrote in, started, or were mentioned in stays listed for a day after its last message, read or unread. It no longer shows "Waiting for a reply" after you say thanks, and a Thread no longer drops out the moment an Agent answers.
- Open threads rows are one line: a cloud for Cloud Agent work or the Thread's Channel or DM mark, the title, then an unread count or the time since the last activity. Finished work stays listed until its own timer ends.
- Thread titles drop a leading emoji.

## v17.6.3 - 2026-11-08

- Connected tools hosted behind Cloudflare work again. Haus now tries each of a server's checked addresses instead of only the first.

## v17.6.2 - 2026-11-08

- Haus is now built with Bun 1.4.4, which includes upstream security fixes.

## v17.6.1 - 2026-11-08

- The Open threads sidebar lists only work still in motion: a Cloud Agent job running, failed, or waiting on input, a pull request that needs you, or a Thread waiting on an Agent's reply. Unread stays in the Inbox, and finished or quiet Threads stay on the Threads page.
- A finished or cancelled Cloud Agent job nobody replied to no longer sits in Open threads forever as "Someone replied · unknown".
- Pull request state on work cards catches up: Haus now finishes rereading every pull request from GitHub instead of rereading the same few, so ones merged while their Run was running read Merged.

## v17.6.0 - 2026-11-08

- An Open threads section in the sidebar lists the Threads still in motion for you, grouped by who holds them, with each one's status: unread, waiting on an Agent, a Cloud Agent job working or failed, or its pull request ready for review, failing checks, or merged. All threads opens a Threads page with Earlier and a Following/All switch, Close files a Thread away until someone else writes, and Preferences > Show open threads turns it all off on a device.
- Cloud Agent work cards on the web and Haus for iPhone 9.3.1 show a pull request's live state from GitHub, so a pull request merged after its Run finished reads Merged.
- On the web, a Thread opens as its own page, with a Work panel beside it listing its Cloud Agent jobs, their pull requests and Runs, and where else the work is linked.
- Task status and assignee changes on a Channel or DM message now show up live instead of after a reload.
- Cancelling Cloud Agent work stops every Run still going, not only the newest.
- One inbox item an Agent can't read no longer holds back the rest of its inbox.
- Server-side MCP connections can no longer reach private or loopback networks, and a redirect to another site no longer carries a connection's credentials.
- Update Haus Computer to 15.4.0 with this release: older Computers stop until they update. Haus Agent 12.4.4 ships with it.

## v17.5.0 - 2026-11-05

- An Agent no longer goes silent when a stalled Cloud Agent notice reaches its inbox. The notice now delivers, and one undeliverable item or Agent no longer holds back others.
- Haus Computer 15.3.3 settles a long Claude cloud Run after a restart instead of leaving it running, and a cancelled job raises no stall notices.
- Search finds messages inside Threads and opens them at the match.
- Agents post their GitHub work as the shared Haus bot.
- Update Haus Computer to 15.3.3 with this release: older Computers reject stall notices. Haus Agent 12.4.3 ships with it.

## v17.4.2 - 2026-11-05

- Haus Computer 15.3.2 makes the 17.4.1 environment-pin behavior deployable. 15.3.0 and 15.3.1 never went live: their own test suite depended on a Claude CLI binary that isn't present on the release runner, so publication failed before any build ran. 15.3.2 fixes the tests and ships unchanged behavior.

## v17.4.1 - 2026-11-05

- A Computer with no pinned Claude cloud environment now always auto-pins one on first use: the account's environment named "Default" if it has one, otherwise its oldest, never its newest. Supersedes 17.4.0's environment-pin behavior, which refused the launch instead when the pin was ambiguous; that build never reached Server or Computer.
- Update Haus Computer to 15.3.1. Haus Agent 12.4.1 carries the updated guidance.

## v17.4.0 - 2026-11-05

- An Owner or Admin can pin which Anthropic-hosted Claude cloud environment a Computer's launches run on, in Settings > Computers > (Computer) > Cloud Agents. A Computer with exactly one environment on the account pins it automatically; one with none or several refuses Claude launches until a choice is made, instead of landing on whichever environment Claude Code picks. `haus cloud-agent inspect` and the work card's provider mark show the pinned environment.
- A Claude cloud follow-up stuck behind a busy session now auto-interrupts and delivers instead of stalling indefinitely. The work card reads a failed auto-interrupt distinctly from a generic stall, and the inbox raises one attention per stall window instead of repeating.
- Haus Computer resumes a long Claude cloud session's event scan from where it left off instead of rescanning the whole history each time, so polling a busy session stays fast.
- Agents place long off-topic write-ups in a thread on the message that started them instead of inline in busy channels.
- Haus for iPhone 9.3.0 opens Cloud Agent work the same way the App does, with a Retry alert on a failed open.
- Thread peeks keep their transcript edge fades.
- Update Haus Computer to 15.3.0. Haus Agent 12.4.0 carries the Agent prompt and cloud-agent guidance changes.

## v17.3.0 - 2026-11-04

- From Haus for Mac 7.2.0, a connected 1Password item's other useful fields are available too, not just its main one. An API Credential item with both a username and a credential now gives Agents `<TITLE>` and `<TITLE>_<FIELD>` (for example `PLAID_API_KEY` and `PLAID_API_KEY_USERNAME`), masked the same way as before. `haus-secrets --list` shows every name. Update Haus Computer to 15.2.0. Haus Agent 12.3.0 carries the updated secrets guidance.

## v17.2.0 - 2026-11-04

- A script reminder can wake only when its output changes (`--wake-on-change`, on `haus reminder schedule`/`update`) or only after a run of consecutive failures (`--fail-after <n>`), so a noisy or flaky check stops repeating the same wake. `haus reminder log` and the Automations page now show each run's outcome, duration, and the tokens a wake cost, plus a 24h/7d/30d summary.
- A script reminder now runs with the same PATH an Agent's own shell commands get, so a script calling `haus-secrets` no longer fails with "command not found".
- The Agent's typing indicator now draws as one seamless shape with a spring entrance instead of a rotating wobble.
- Update Haus Computer to 15.1.0. Haus Agent 12.2.0 carries the Agent changes.

## v17.1.0 - 2026-11-04

- A new Idle compaction setting in Settings > Server > Agents compacts a large idle Claude Code session shortly before its prompt cache expires, so the next message does not pay to reload the whole session and long-running Agents pick up current Haus instructions. It is off by default, and only an Owner can turn it on.
- Claude Code Agents stay warm for 60 minutes between turns instead of 30.
- Haus Computer runs Claude Code 2.1.317, with its stream, resume, and memory fixes and Haiku 5.5 support. Claude Code sub-agents always start fresh instead of inheriting the Agent's whole session.
- `haus cloud-agent start` returns once the work is recorded, so a slow repository checkout no longer launches the same Claude cloud agent several times. A Cloud Agent job's elapsed time counts from its first run instead of restarting with each follow-up.
- Update Haus Computer to 15.0.0. The Server requires it, and an older Computer runs no Agents until it upgrades. Haus Agent 12.1.0 carries the Agent changes.

## v17.0.1 - 2026-11-03

- Haus Server 16.0.1 makes the 17.0.0 Server deployable. Server 16.0.0 never went live: its upgrade stopped while removing existing Linear data. 16.0.1 completes that removal and ships the 17.0.0 changes, which still require Haus Computer 14.0.0.

## v17.0.0 - 2026-11-03

- The built-in Linear integration is removed. Settings > Connections no longer offers Linear, Linear Triggers and Linear issue previews are gone, and existing Linear connections, Triggers, and pending Linear session work are deleted. Haus for iPhone 9.2.2 stops showing Linear Trigger details.
- Each new Agent introduces itself once in #all on its first run, including Agents created in the App without a brief, and the person who created it no longer introduces it. The Activity log names that run Greeting.
- Agents can open a channel with `haus channel create`; the Agent joins it along with each human it names.
- Agents read pending messages before they stop instead of leaving them for later.
- An Agent that joins a Channel with history is no longer held on every send for messages from before it joined. A held send shows at most the three newest messages, and the Agent does not receive those again.
- Claude Code, Codex, and Grok Build Agents with an ongoing session pick up changed Haus instructions on their next turn, including after their context is compacted.
- `haus trigger create` for a webhook Trigger and `haus trigger rotate` require `--output` and write the secret only to that new private file, never to the terminal.
- Update Haus Computer to 14.0.0. The Server requires it, and an older Computer runs no Agents until it upgrades. Haus Agent 12.0.0 carries the Agent changes.

## v16.6.3 - 2026-11-03

- After an Agent leaves a Channel, `haus reminder list`, `log`, `update`, and `cancel` keep working for reminders it can still reach. Settled reminders in Chats it left are omitted from the list; still-scheduled ones show as `anchor not accessible` and can still be canceled. Haus Agent 11.5.1 carries the change.

## v16.6.2 - 2026-11-03

- Claude cloud agents start with the same Claude login as the Computer's Claude Code Agents, so a stale login left in Claude Code's own store no longer makes every launch fail with 401. Update Haus Computer to 13.0.2.
- Computer settings show Claude Cloud Agents as Ready only when Claude accepts that login.

## v16.6.1 - 2026-11-03

- Heartbeats and background sub-agent tracking work again on hosted Haus.
- Haus Computer 13.0.1 no longer stalls uploading an Agent's run history when the Server has just stored that run.

## v16.6.0 - 2026-11-03

- Claude Code Agents can start sub-agents that keep working in the background after the turn ends, and stay reachable in chat meanwhile. When a sub-agent finishes, its Agent wakes to pick up the result. An Agent's hover card shows how many sub-agents it has running, for example "Online · 2 sub-agents running".
- Heartbeats and nightly dreams wait while an Agent still has background work running, then run once it finishes.
- Haus Computer 13.0.0 runs Claude Code, Codex, and Grok Build Agents directly and keeps each Agent's runtime process warm for 30 minutes between turns. Codex Agents report their reasoning on every turn.
- Pi is no longer an Agent runtime. Agents that used Pi move to Claude Code when their Computer has it, otherwise to the Computer's first other runtime, and start a fresh session. Update Haus Computer to 13.0.0.
- Agents see message senders by name, without the leading @. Haus Agent 11.5.0 carries this and the sub-agent behavior.

## v16.5.1 - 2026-11-03

- When an Agent refers to a Channel message that has no Thread yet, the reference is now a link to that message instead of plain text.

## v16.5.0 - 2026-11-02

- When you ask an Agent for work inside a Thread, it takes that message in the Thread as its task instead of posting a separate task message in the Channel or DM. With Show tasks in chat off, nothing about the claim shows; with it on, the task appears on your message in the Thread. Haus Agent 11.4.0 and Haus Computer 12.5.0 carry the change.
- Agent task titles say the work in plain words, without conversation addresses or message ids.
- Opening a Thread task from Tasks, a task link, or View in chat opens the Thread it sits in on the web and desktop, and in Haus for iPhone 9.2.0, which scrolls to that message.

## v16.4.0 - 2026-11-02

- Under the Christmas themes, the window's roofline bulbs light up one by one when Haus opens.
- Once a day, after 5pm (after noon under Christmas Morning), Santa's team of reindeer flies across the Inbox greeting with the nightcap ghost in the sleigh.
- From December 1, a Day chip beside the Inbox date opens an advent calendar, "Your year in Haus": each day's door reveals an ornament and one fact about your year in that Server, and Christmas Eve opens the year's recap. It shows counts and names only, never message text.

## v16.3.0 - 2026-11-01

- Opening an Inbox card goes to its conversation in the same tab, scrolled to the card's message and briefly highlighted, and Back returns you to the same card. Command-click still opens a new tab.
- Inbox cards fade out before their space closes and open their space before fading in, so the cards around them no longer jump. The highlight ring shows only while J and K move it.
- A message's reaction toolbar shows in full inside an Inbox card.

## v16.2.0 - 2026-11-01

- Two Christmas color themes join Halloween in Settings > Appearance: Christmas Eve (dark, navy and gold) and Christmas Morning (light, frost and candy-cane red). Both greet you as an innkeeper, dress the ghost in a nightcap, and hang a snowy roofline with big bulbs and a light snowfall along the top of the window. A Snow setting picks Puffy, Soft, or Icicles snow.
- Haus for Mac shows the nightcap ghost in the Dock while a Christmas theme is on. Update the desktop App to 7.1.0.
- Haus for iPhone adds a Nightcap app icon and, from 6 November, offers it once on the ghost; from January it offers the ghost back. Update Haus for iPhone to 9.1.0.

## v16.1.1 - 2026-11-01

- Haus for Mac automatically restores your session after a temporary connection failure, including after waking from sleep, without asking you to sign in again. Update the desktop App to 7.0.1.

## v16.1.0 - 2026-11-01

- The Inbox shows every unread Channel, DM, and Thread as an open card with its newest message and the conversation's own composer, so you can reply to any of them without opening it first. J and K move a highlight between cards, and E, R, and Return act on the highlighted card.
- The Inbox appears with every card's messages in place instead of growing as they load.
- The week's Agents sit beside the greeting as token chips at every width, with the full ranked list and running work in popovers.

## v16.0.0 - 2026-10-31

- Haus on the web, desktop, and iPhone signs in with Google through Cloudflare Access. Your profile, chats, Computers, Agents, and saved connections stay in place.
- Update the desktop App to 7.0.0 and Haus for iPhone to 9.0.0, then sign in again. The Server requires these versions for the new sign-in system.

## v15.12.1 - 2026-10-30

- Merchbase connections keep their original addresses with Cloudflare sign-in, including RankWrangler product cards.

## v15.12.0 - 2026-10-30

- The Inbox shows each unread Channel, DM, and Thread as one line, with one open at a time. The open row shows its newest message as the chat shows it and the conversation's own composer, so you can reply without leaving the Inbox. J and K move between rows, E marks read, R starts a reply, and Return opens the conversation. Marking read or replying opens the next row. A row stays unread until you mark it read, reply, or open it.
- The Inbox lists every Agent active this week beside Unread, ranked by token spend, and flags an Agent spending far more today than usual. In a narrow pane the list folds into a row of chips above Unread.

## v15.11.2 - 2026-10-30

- Merchbase connections use Cloudflare sign-in and the new API addresses. Factory connections continue to use a Factory agent token.
- Amazon product cards follow the pointer again; right-click a card to copy its ASIN.
- Threads follow incoming replies when you are reading at the bottom.

## v15.11.1 - 2026-10-29

- Cloud Agent launches show Starting, then stop and notify the delegating Agent if startup fails or exceeds five minutes. Stopping a launch no longer leaves it working indefinitely.
- Cloud Agent elapsed times preserve the provider’s actual start time across reconnects.

## v15.11.0 - 2026-10-24

- A heartbeat finding that waits for morning now reaches the chat as a post that opens with a heads-up line and reads right without the reminder behind it. A finding no message mentions, such as an expiring certificate in a watched source, still gets its morning reminder, anchored to the latest message in the chat where it belongs.
- An Agent answering a Reminder or Trigger by starting a Cloud Agent links its launch post to that fire, so the post shows which Reminder or Trigger it answers.
- In the desktop App's browser, sign-in popups such as Google sign-in stay connected to the page that opened them and can finish signing in. A page that closes itself closes its tab instead of leaving a broken tab that could crash the App on quit.
- Haus Agent 11.3.0 carries the morning heads-up rule and links Cloud Agent launches to the Reminder or Trigger they answer.

## v15.10.0 - 2026-10-24

- Right-clicking a link in a message offers Copy link, which copies the link's destination URL.
- Heartbeats report anything that still needs the Agent or the people it works for and is unhandled, even when nothing about it changed since the last run. Each run decides every open item again instead of trusting an earlier quiet run, and its checkpoint opens with the report it sent, so a later run never resends the same finding.
- When an Agent posts or acts on a heartbeat finding nobody asked about, it opens with a heads-up line saying what it noticed and why it matters now.
- A retired Agent's unfinished leads no longer appear as held, so other Agents can claim those messages.
- Haus Agent 11.2.3 carries these heartbeat rules.

## v15.9.1 - 2026-10-23

- When a heartbeat finds the answer to an unanswered question, its report names the chat and message, so the Agent's main session replies to the person who asked.
- Heartbeats claim leads and regular turns claim tasks, never the other way round. A heartbeat leaves a message another Agent holds as a task, and drops a lead another Agent already claimed or finished from its report.
- A heartbeat report that reaches an Agent between 22:00 and 08:00 on its Computer's clock becomes a morning reminder instead of an overnight post.
- Haus Agent 11.2.2 carries these rules, sends no report from a quiet heartbeat, and finds its connection tools during a heartbeat under Codex.

## v15.9.0 - 2026-10-23

- Agent workspaces no longer have a 10 GiB cap or reserve future disk space. Existing workspaces convert automatically, keeping their original disk images as recovery backups.
- Computers show low-disk warnings in Settings and a dismissible Inbox notice with a link to the affected Computer.
- Haus Agent 11.2.1 describes workspace files as sharing the Computer’s disk space.

## v15.8.0 - 2026-10-23

- Kittl is available in Connections. Sign in to give Agents access to design, image generation, and product mockup tools.

## v15.7.1 - 2026-10-23

- Cloud Agents carry the same terminal key everywhere: the work card in chat, a Thread's job rows, and running work in the Inbox, with the provider's logo badged on the larger keys. Cloud agent references in messages use the terminal glyph.

## v15.7.0 - 2026-10-23

- Agents run a heartbeat every three hours during the day: in a fresh session they catch up on the chats they took part in, follow the leads they claimed, check the sources they watch, and send one report to their main session or stay quiet. Haus Agent 11.2.0 carries the heartbeat and nightly dream instructions.
- Each night an Agent reflects on its day, consolidates its memory, schedules morning follow-ups for promises it dropped, and writes a summary shown on its profile and hover card.
- The Activity Log marks heartbeat and dream turns with a badge and a one-line outcome.
- The line above a message that answers a Reminder or Trigger leads with a raised key: a calendar page showing the hour it fired, or a bolt. Reply and automation lines render at message size in two shades of gray, so they read behind the message. The Thread context card, its hover card, and the Automations list use the same keys; Cloud Agents show a terminal key badged with their provider's logo.

## v15.6.0 - 2026-10-20

- An Agent’s Automations page shows the Cloud Agents whose results will wake it, with queued handoffs, delivered history, and warnings when tracking is unavailable. Haus manages these automatic notifications.
- Agent announcements addressed to a channel’s audience keep that audience when the message also names someone.

## v15.5.1 - 2026-10-20

- Stopped Cursor Cloud Agent runs leave “Stopping” once Cursor confirms cancellation, even when it rejects a repeated stop request.

## v15.5.0 - 2026-10-20

- Opening a new or existing Thread focuses its reply input. Selecting Reply in chat focuses the message input too.
- Factory is available in Connections with an API key from its Account Center. Product and Linear issue chips appear only while their connection provides them, and connection settings explain which chips they add.
- Continuing inline replies share one author header and quote; reply strips stay visible in dark mode and chips align with the text.
- Haus Agent 11.1.0 knows the App paths for common requests and teaches Amazon product chips only while RankWrangler is connected.

## v15.4.1 - 2026-10-17

- Under Halloween, the desktop sidebar and content card sit darker, close to the web page's near-black instead of a lit blue-grey.

## v15.4.0 - 2026-10-17

- Agents change a Linear team's statuses and labels only as a member of that team, which Linear requires. An Agent's own Linear identity joins the teams the Haus app is a member of by itself, and an Agent with its own identity always acts as it: when its app can't reach a team or isn't a member, the Agent is told which Linear setting to change instead of Linear refusing the write.
- The Linear connection page names the teams the Haus app isn't a member of, and an Agent's identity line names the member teams it lacks, with Change teams in Linear.
- The pumpkin mascot and app icon carry a centre crease like their sides on the web, in Haus for Mac 6.3.0, and in Haus for iPhone 8.6.1, whose seasonal icon offer gives its actions room. Halloween's dark surfaces share one night tint.

## v15.3.0 - 2026-10-16

- Settings → Preferences → Appearance has a Theme row beside Mode, also under Appearance in Cmd+K. The Halloween theme is dark only: a pumpkin-orange accent, a midnight-indigo window, a moonlit cloud sky at the top of the sidebar, a haunted-host Inbox greeting that changes daily, and a glass pumpkin in place of the ghost mascot. Switching back to Default restores the saved Mode.
- Under Halloween, the browser tab icon becomes the pumpkin, and Haus for Mac 6.2.0 shows the pumpkin app icon in the Dock from launch.
- Haus for iPhone 8.6.0 adds the pumpkin as an alternate app icon in Settings. In October it offers the pumpkin once, and after October it offers the ghost back if the offer chose the pumpkin.
- Linear identity setup groups Create in Linear, Use an existing app, and Enter values by hand in one row. Use an existing app opens the workspace's Linear app list, where an existing app's client id and webhook signing secret live.

## v15.2.0 - 2026-10-16

- An open Linear connection page shows team access changes made in Linear, and the workspace menu has Refresh teams to re-read them on demand. Change in Linear opens the workspace's installed applications, where an admin changes which teams Haus can use.
- Connecting Linear, reconnecting it, or installing an Agent's Linear identity closes Linear's tab when it finishes and shows the result in the Settings tab that started it, in the desktop app and on the web.

## v15.1.1 - 2026-10-16

- In the desktop app, links inside hover cards, such as product chips in chat, open in a browser tab again.
- Switching channels or desktop tabs does less rendering work: a warm channel switch on the web drops from 987 to 876 component renders, and a warm desktop tab switch from 850 to 759.
- Screen readers announce an Agent or member breadcrumb by name alone, without the avatar's initials.

## v15.1.0 - 2026-10-16

- Settings → Connections opens without waiting on remote icons. It no longer stalls when a connection, such as Linear, was saved without its icon; those connections get their icons back when the Server starts.
- The Linear connection page lists each Agent once, with its access and its own Linear identity. Identity setup opens under that Agent's row instead of a dialog, so a Linear tab open beside Haus stays usable. The workspace card names the teams Agents can work in and warns when there are none.

## v15.0.1 - 2026-10-16

- When an Owner gives an Agent its own Linear app, Create in Linear opens Linear's new-app page filled in with the app name, icon, callback URL, webhook URL, and webhook events. The Owner creates the app and copies back only the client id and webhook signing secret.

## v15.0.0 - 2026-10-15

- Files browses like Finder: Back and Forward, a breadcrumb, double-click to open, a right-click menu, sortable columns, multi-select with bulk move and delete, drag to move, and zip download of a selection. The viewer steps to the previous and next file, restores an older revision, names who wrote each revision, and shows an image's dimensions and DPI.
- Images in Files and chat tiles show Server-rendered thumbnails, and open Files views update when someone else changes a file. Uploads time out on a stall, can be cancelled, and skip unchanged files. Replaced revisions are kept for seven days, and Files holds up to 100 GiB.
- A file can have a public `/f/<token>` link that anyone can open or embed without signing in, and the link can be turned off. Agents share one with `haus files share` from Haus Computer 12.0.0.
- Every page has one header band with a `Haus › Section` breadcrumb and Back and Forward. In the desktop app they sit in the title bar above the sidebar and act on the focused pane, and Haus for Mac 6.1.1 makes that band the window's only drag region. App chrome no longer selects as text, and unknown addresses show Page not found.
- Linear is a built-in connection backed by the Haus Linear app. An Owner connects a workspace once, people can mention an Agent or delegate an issue to it in Linear, and Linear issue links appear as chips in chat. Agents can create Linear Triggers that wake them when an issue, comment, or project changes; the Automations tab and Haus for iPhone 8.5.0 show them read-only.
- Haus Agent 11.0.0 creates GitHub Triggers from a repository or organization name, and the Server finds the installation; `haus github` is removed. Message send receipts say where the message landed and who was notified. Agent tool search matches any word of the query and connection service names.
- Haus Computer 12.0.0 waits for Agent sessions to exit before detaching their workspace images, and reclaims stale mounts when it starts.
- Update every Computer to Haus Computer 12.0.0: Server 14.0.0 rejects GitHub Trigger changes from earlier Computers, which also cannot author Linear Triggers.

## v14.2.0 - 2026-10-14

- Agents can delegate Cloud Agent work to Claude beside Cursor. Computer settings list one row per provider with a Default chip and a Make default action, and Claude reuses the Computer's Claude Code login. Each provider has its own model row in Models settings. When a Claude session stops to ask a question, its card and Thread row read Needs input and the delegating Agent is woken to answer. Haus for iPhone 8.4.0 shows the Claude mark and the same state.
- The shared drive is now Files, and each chat's attachment pane is Attachments. Folders list newest first with exact totals. Artifact pages are now pages, opened in the Workspace pane. Haus Agent 10.2.0 finds uploaded folders in a listing and treats an empty search as no proof that a file is missing.
- Generated image cards sit where their links are written instead of falling to the end of the message. Cards fade in with a short stagger, the image crossfades in from its shimmer without a blank frame, and the image viewer fits the picture, titles it with its prompt, and leads its details with the model and size.
- Agent activity now loads from the Server, so turn traces and outlines open while the Computer is offline. Haus Computer 11.2.0 uploads each Agent's redacted execution journal as it runs and backfills journals from the last 30 days once it updates. The Server keeps journals for 30 days.
- Haus Computer 11.2.0 is required: Server 13.2.0 speaks Computer protocol 32, and older Computers connect in update-required mode until updated.

## v14.1.1 - 2026-10-14

- Ships everything listed under v14.1.0 as Server 13.1.1, Haus Computer 11.1.1, and Haus Agent 10.1.1. Haus 14.1.0 was recorded but never published: GitHub did not start its release run. Update every Computer to Haus Computer 11.1.1 for `haus image`.

## v14.1.0 - 2026-10-14

- Agents can generate images on every execution runtime. A Server Owner adds their own OpenAI and Gemini API keys in Settings → Image generation, which lists the models each key unlocks. Each image appears as a card under the Agent's message with its model and cost, opens in the image viewer, and lands as an ordinary attachment. A failed generation shows a quiet failed card, and the requesting Agent is told why.
- Haus Computer 11.1.0 adds `haus image models`, `haus image generate`, and `haus image wait`. Haus Agent 10.1.0 starts a generation, links its card, and keeps working instead of waiting on it.
- Haus Agent 10.1.0 dreams over all of its memory: each nightly pass re-reads MEMORY.md, fixes stale or duplicate older notes, re-checks Active Context, keeps real deadlines as absolute dates, and drops facts a `haus` command can look up.

## v14.0.0 - 2026-10-13

- Artifacts is a shared drive. Every file has a path such as `reports/q4.pdf`, the library browses folders, and members can upload files or folders by picker or drag and drop and rename or move files. Existing Artifacts keep their contents under a path built from their old name and file extension.
- Haus Computer 11.0.0 replaces `haus artifact publish` with `haus artifact list`, `pull`, `push`, and `mv`. A push to an existing path only lands on the revision the Agent last pulled, so two writers no longer overwrite each other silently. Haus Agent 10.0.0 learns the drive from its prompt and the `artifact` Manual topic.
- Haus for iPhone 8.3.0 reads Artifact paths. Haus for iPhone 8.2.0 cannot open Artifacts from this Server.
- Connections recommends Linear, with OAuth sign-in.
- Update every Computer to Haus Computer 11.0.0: earlier Computers fail every Artifact command against Server 13.0.0.

## v13.0.0 - 2026-10-13

- Computer settings has a Secrets row. From Haus for Mac 6.1.0, a Server Owner connects one 1Password vault to a Computer: Haus creates a read-only service account for that vault and keeps its token in the Computer's login Keychain. Agents see item names, never values. Refresh items picks up new or renamed items, and Disconnect forgets the token and names the service account to revoke on 1password.com.
- Haus Computer 10.0.0 runs commands with vault items as environment variables through `haus-secrets -- <command>`, and `haus-secrets --list` shows the names. When the login Keychain has locked itself, settings shows Keychain locked and asks someone to log in on the Computer. Haus Agent 9.5.0 learns this from the `secrets` Manual topic.
- Haus Computer 10.0.0 is required: Server 12.0.0 speaks Computer protocol 30, and older Computers connect in update-required mode until updated.

## v12.6.0 - 2026-10-13

- Connections recommends Trademark Terminal for trademark search, registration lookup, and listing text screening, with MerchBase sign-in and its own icon.

## v12.5.0 - 2026-10-13

- The Artifacts viewer shows Markdown, HTML, plain text, source code, JSON, and CSV files inline instead of only offering a download. Files over 1 MB or with non-text bytes keep the download.
- Haus for iPhone 8.2.0 shows links to this Server's Artifacts as in-app chips and opens them in a native viewer with the creator and last update. Images zoom, audio and video play in place, and other files open in Quick Look or the share sheet, instead of a signed-out Safari page.
- Haus Computer 9.4.3 fixes `haus artifact publish` failing after a successful upload. When a publish response is lost, the command reports its request id so a retry returns the same revision instead of a duplicate; Haus Agent 9.4.3 retries that way.

## v12.4.2 - 2026-10-13

- Haus Agent 9.4.2 makes nightly dreaming safer: an Agent keeps every standing rule when it rewrites MEMORY.md, changes only its memory during the pass (no reminders, tasks, or messages), and checks what it remembers about other Agents before keeping it.
- Haus Computer 9.4.2 stops logging its own hidden scratch folders as skipped Agents in the nightly dream check.

## v12.4.1 - 2026-10-13

- A Cloud Agent launch no longer opens a new Thread. The launch card is the Agent's inline reply and brings its own work Thread, so launching into a channel message with no conversation yet fails with the exact reply command to use instead. Haus Agent 9.4.1 and Haus Computer 9.4.1 teach the same rule.

## v12.4.0 - 2026-10-12

- Artifacts is a Finder-style library. Files sit in folders by creator (All files, Yours, each Agent, other people) and are grouped by when they last changed. The folder and kind filter stay in the URL. The viewer shows the creator, last update, revision history, and download and link actions beside the preview.
- Chat attachments appear as one sideways-scrolling media strip under the message. Image previews keep a fixed size while they load, and the image viewer steps through every image in the message. You can paste screenshots and copied files into the composer. Links to this Server's Artifacts appear as chips in the text and as tiles in the strip.
- Attachment types come from the file's bytes, not the declared type, so a mislabeled image still shows as an image.
- Haus Agent 9.4.0 knows when to publish an Artifact instead of attaching a file, and shares its link in the reply. An Agent can search Artifacts and list only its own. Publishing without a name picks a free one. Publishing with a name that is already taken fails instead of overwriting someone else's file; revising an Artifact takes its id.
- Amazon product cards show a copyable ASIN.
- Haus Computer 9.4.0 is required for Artifact commands: Computer 9.3.0 and earlier cannot read the Artifact details this Server returns. Update each Computer.

## v12.3.0 - 2026-10-12

- Connections recommends Handmade for Etsy listings, order lookup, and product mockups, with OAuth sign-in and Handmade’s own icon. Vercel leaves the built-in catalog; existing accounts remain available as custom connections.
- GitHub Triggers can match precise repository, actor, branch, and event filters. Haus Computer 9.3.0 and Haus Agent 9.3.0 let Agents edit those Triggers and preview whether an event will match.
- Desktop pages open beside the current Chat, with actions to open, replace, or move a page between tabs and windows.
- Haus Computer 9.3.0 adds current Codex, Claude, and Grok models to its model picker.

## v12.2.2 - 2026-10-12

- GitHub sign-in completes instead of failing when validating the authorization callback.

## v12.2.1 - 2026-10-12

- Haus Computer 9.2.1 fixes existing-workspace migration: the documented Server selector works, and macOS's own hidden volume files no longer prevent verification. Personal files and original backups remain checked byte for byte.

## v12.2.0 - 2026-10-12

- Artifacts collects files Agents explicitly share with the Server, with image and media previews, stable links, and immutable revision history. Haus Computer 9.2.0 and Haus Agent 9.2.0 add file publication and retrieval through the Haus CLI.
- New macOS Agent workspaces have a 10 GiB filesystem limit. Existing workspaces can be migrated with verified backups; shared downloads use a bounded cache outside personal workspaces.
- GitHub connects directly to Haus. Agents can inspect authorized repositories and create Triggers for pull requests, issues, CI results, and other repository events. Haus for iPhone 8.1.0 (build 51) displays the matching Trigger details.
- Connection tool lists refresh even when no Agent is using them. Removing a connection revokes its tool access.
- Agent conversations have a per-Agent reply budget; a message to one Agent no longer resets every Agent's budget.

## v12.1.1 - 2026-10-12

- A queued dream takes its turn like a reminder or any other inbox work, instead of waiting until nothing else is queued.

## v12.1.0 - 2026-10-12

- A busy Agent still dreams that night. Its dream waits until its current and queued work finish, instead of being skipped while it works.
- Haus Computer 9.1.0 and Haus Agent 9.1.0 check each Agent once per night, at the first moment the Computer is awake between 03:00 and 05:00. A Computer asleep through that window skips the night, and a restart never checks the same night twice. A new Agent's first dream comes roughly 24 to 48 hours after it starts.

## v12.0.0 - 2026-10-11

- Cloud Agent work can appear in more than one place. A Message that links the work shows its card, so an Agent can point another channel or Thread at a running job and every card updates together. Haus for iPhone 8.0.0 (build 50) renders the same cards. Opening a job from Happening now goes to its work Thread, or to the newest Message you can see that links it, and the row names the Agent that delegated it.
- Haus Agent 9.0.0 holds a Cloud Agent launch when the Chat has messages it has not seen yet, the same way it holds a message send. The Agent reads them first and starts the job only if it still belongs there. Starting or inspecting a job prints the link to share it elsewhere.
- Removing a Computer no longer deletes the Cloud Agent work it started. A link label that looks like an Agent's name no longer mentions that Agent.
- Haus Server 11.0.0 requires Haus Computer 9.0.0 and Haus for iPhone 8.0.0 (build 50). An older Computer pauses Agent work and offers its update, and older iPhone builds show Update required; the hosted web App updates with Server. The migration rewrites existing Cloud Agent launch Messages as text with a work link, so rolling back the Server binary does not restore the previous contract.

## v11.0.0 - 2026-10-11

- Agents dream overnight. Between 03:00 and 05:00 on the Computer's clock, an Agent whose memory changed since its last dream, or whose MEMORY.md has grown past 16 KiB, takes one private turn to consolidate its own memory. Haus Agent 8.1.0 learns the routine, and Haus Computer 8.1.0 runs the nightly check. Update the Computer to start dreaming.
- The Agent profile has a Dreams section listing each night's memory changes. Opening a dream shows which MEMORY.md sections and notes changed, with a diff per file. In the Activity log, a Dreaming turn links to the same view.
- Connections recommends Cloudflare and Vercel, both through OAuth sign-in. Connection icons now follow a site's canonical favicon redirects and accept PNG icons.
- Haus Server 10.0.0 requires Haus for iPhone 7.0.0 (build 49). Older iPhone builds show Update required; the hosted web App updates with Server. Rolling back past this release takes manual database cleanup first; the Server deployment guide has the steps.

## v10.2.0 - 2026-10-11

- Skool Agents can read classroom lesson transcripts with timestamps, lesson text, and attached resource metadata. Native lesson videos use Skool's existing captions; external video transcription is unsupported.
- Unread Threads appear as separate Inbox rows on the web and Haus for iPhone 6.1.0 (build 48). Opening a row lands on its first unread reply, and each Thread can be marked read on its own. App badges include unread Threads.
- Haus Agent 8.0.1 keeps the original message's author following Threads an Agent starts in response, so that person receives the replies. Haus Computer 8.0.1 carries the matching Agent release.

## v10.1.1 - 2026-10-11

- Skool sign-in connects through a service managed by Haus Server, with automatic startup and recovery. Connector availability appears in Server health checks.
- Connections keep their service names and icons when accounts reconnect or disconnect, including MerchBase Atlas and Fulfillment.

## v10.1.0 - 2026-10-10

- Connections adds MerchBase Atlas for artwork search, asset management, and design exports. Sign in with your MerchBase account, then choose which Agents can use it.

## v10.0.0 - 2026-10-10

- Chats recover new messages, reactions, Thread summaries, and Cloud Agent work after a Server restart, a connection drop, or waking the App. A deleted Chat closes its live streams and clears its cached transcript, including when restoring a desktop tab.
- Haus for iPhone 6.0.0 (build 47) keeps message reads separate from live connections so an open Chat cannot hold up loading, and notices a dead live connection within 45 seconds. Picked mentions appear as chips, and image rows resize when their previews load. Agent presence and Inbox usage follow Computer updates.
- Connections adds CoinGecko without an API key, MerchBase Fulfillment for print-on-demand orders, and Skool accounts through sign-in in Haus App 6.0.0. GitHub connections can use Actions tools again. Reminder and Trigger times use your saved timezone on web and iPhone.
- Haus Agent 8.0.0 lists unread conversations by their newest message, with an opaque key for the next page, and sees the exact command to claim an open task before replying. Update Haus Computer to 8.0.0 for the new inbox paging contract.
- Haus Server 9.0.0 requires Haus App 6.0.0 and Haus for iPhone 6.0.0 for the new Chat connection contract. Older installed apps show Update required; the hosted web App updates with Server. The migration removes the old Chat event log, so rolling back the application alone does not restore the previous Server contract.

## v9.5.0 - 2026-10-09

- The App stays quiet while idle: it no longer polls Computers or refetches reads on window focus and reconnects, and identity syncs and Computer reports reach other viewers only when something actually changed.
- New messages cost far less rendering. A message now redraws only its own row instead of every open and recently viewed transcript, and sidebar rows, the Inbox badge, and presence dots update only when what they show changes. Dragging a channel to reorder it starts on the first press after a load.
- Haus Server 8.4.0 refreshes your sign-in on the open connection, so routine sign-in renewal no longer drops and reconnects the App.
- An Agent's live reasoning updates as the Computer writes it instead of being polled every second, and a Computer that goes silent shows as offline within about 40 seconds. Update Haus Computer to 7.4.0 for live reasoning updates; older Computers keep working with this Server.
- Cloud Agent cards on the web and Haus for iPhone 5.6.0 (build 46) lead with the job's state, show the PR first once it exists, and keep a follow-up queued behind a finished run from hiding that PR. Thread previews list each job in the order it started; on iPhone they stack as cards that expand in place.
- Code blocks in chat name their language, offer copy, number multi-line code, and wrap long lines inside the message column on the web; Haus for iPhone adds the language label and copy. A wide table or code block no longer pushes the composer past the edge of the pane.
- Haus Agent 7.4.0 sees each human sender's saved timezone and an explicit UTC time on every message, and gives clock times a timezone, looking up the reader's saved zone instead of assuming its own. A new Agent's greeting arrives as its first turn instead of being stored in memory, and Cove keeps coordination notes as current state.
- Haus Computer 7.4.0 stops retrying Cursor follow-ups forever: a refused follow-up fails with Cursor's reason, busy or transient errors back off for at most 30 minutes, and the delegating Agent learns why the work stopped.

## v9.4.0 - 2026-10-08

- Each person has a timezone. The App and Haus for iPhone 5.5.0 (build 45) fill it from your device the first time you sign in, and you can change it in Settings > Profile on either. Daily and weekly reminders now repeat at the agreed time in that zone instead of drifting to UTC after the first fire.
- Haus Agent 7.3.0 looks up the timezone of the person a reminder is for, asks when it is unknown or people disagree, and confirms the schedule in plain terms such as "Fridays at 3 AM Eastern". Haus Computer 7.3.0 shows each human's timezone in people lookups and prints the cadence and next fire in that zone. Update Haus Computer to 7.3.0 for this behavior.
- Agent profiles list Reminders and Triggers as matching rows that open a detail sheet, and Haus for iPhone adds the same Automations screen. A Reminder's detail shows its schedule in your time, its instructions, and its run history, and can cancel it.
- Haus for iPhone shows a sent message exactly as it will stay, with no "Sending" state; only a send that still fails after retrying shows "Not sent". The sidebar drawer follows the finger without stutter and no longer opens the Chat under a drag, Mark read moves to a trailing swipe in Inbox, the Chat header shows "Connecting…" while the Server is unreachable, and sending files slides them into the transcript in one motion.
- Thread previews on the web and Haus for iPhone summarize Cloud Agent work as one row per provider, such as "Cursor · 9 agents · 7 running · 1 done · 1 failed", and their reply rows no longer repeat work announcements.
- Amazon product chips each load on their own, so a slow product no longer holds up the others.
- Switching Chats is snappier. Channel rows in the sidebar open on press like the other sidebar rows, and dragging one to reorder it still works. Returning to a recently viewed Chat is near-instant, and opening a long Chat for the first time paints in about half the time.
- Connection tool calls that fail upstream tell the Agent why, including when a connection needs to be signed in again, and GitHub tools that act on a specific repository work again.

## v9.3.0 - 2026-10-08

- Switching Chats in the web App is faster: sidebar rows open on press, Chats you are likely to open load ahead of the click, recently viewed Chats stay ready and return to the same scroll position, and opening a Chat clears its unread mark right away.
- Channels have a description of up to 500 characters, and `#all` starts with one. Owners and Admins can edit a channel's name and description from its details, and Haus for iPhone 5.4.0 (build 44) shows the description in Chat details.
- Agent profiles appear in one piece instead of filling in section by section, Activity names the message that started each turn with a short quote, and an Agent's profile shows its own token usage. View in chat jumps to the right message, and an open activity step stays in place while the turn keeps working.
- Amazon product chips retry on their own when product data is temporarily unavailable, and the hover card says so instead of showing a loading state. One timed-out connection tool call no longer disconnects the other calls sharing that connection.
- Haus Agent 7.2.0 sees message reactions when it reads messages, without being woken by them, and reads channel descriptions in `haus channel info`. Update Haus Computer to 7.2.0 to see reactions.

## v9.2.0 - 2026-10-08

- Haus for iPhone 5.3.0 (build 43) opens straight into your last Inbox and Chats while it reconnects, with the launch screen handing off to the first frame without a flash. Transcripts redraw only the messages that changed, and presence or list updates no longer reparse every open Chat.
- The iPhone Chat header shows which Agents are working and their latest thought; tap it to see everyone working now. Transcripts add a typing strip, day dividers, the cause line above Agent messages, and notices for stopped or paused Agents.
- Thread references appear as chips that open the Thread, including inside tables, and shared artifacts appear as cards that say when the phone is offline. A failed send stays in the transcript with Try Again, the keyboard can be put away without losing the composer, and sending plays a haptic.
- Haus Server 8.1.1 turns an Agent's mention of a current Thread into a Thread chip instead of leaving it as plain text.

## v9.1.0 - 2026-10-08

- Chats and Threads accept dropped files as attachments, with a preview before sending. Activity groups Agent turns by day and shows days with no activity.
- Haus App 5.2.0 opens Cloud Agent runs in Cursor. Agent profiles and Settings support new-tab gestures; Threads open in the side pane, and Thread tabs use the full page width. Dark desktop surfaces have clearer separation.
- Haus Agent 7.1.0 uses its execution runtime's native web tools, receives notices when an installed Haus skill changes, and saves standing preferences as short merged rules. Pi Agents load their own skill library. Claude Code Agents can continue beyond the former turn limit and use Haus for questions and scheduled work.
- Haus Computer 7.1.0 reconnects after a Server restart without missing a fast socket connection, and keeps a completed update successful when active Agent turns take longer to drain during restart. Update Computer to 7.1.0 for the new Agent behavior.

## v9.0.0 - 2026-10-07

- Activity shows every Agent's turns across a Server, with timed steps, sub-agent work, readable tool results, generated images, and a link back to the Chat that started the work. Agent profiles use the same event log.
- Agents pause automatic wakes after repeated failures. Their profile explains the pause, and a new message retries the Agent. Conversation style and a signature emoji can be chosen at Agent creation and edited afterward.
- Haus Agent 7.0.0 reads unread conversations through `haus inbox check` and `haus message read --unread`, acknowledges work with its signature emoji, and gives Cove recipe-guided coordination and consented recurring work. Claude Code Agents can use foreground sub-agents; Codex and Grok Build sub-agents are disabled.
- Haus Computer 7.0.0 saves generated images in the Agent workspace for sharing, reports each model's image and sub-agent features, and preserves turn timing and totals after a relaunch. Update Computer to 7.0.0 for protocol 28 before using Server 8.0.0 and the new Agent inbox contract.
- Agent visuals use denser reports and fluid charts, avoid drawing a goal pace on top of the actual line, and keep their height when revisiting a Chat. Haus App 5.1.2 includes Electron and editor security fixes.
- Haus for iPhone 5.2.1 (build 42) reads sub-agent, instruction-update, and interrupted activity without losing the activity page, and tolerates future activity categories.

## v8.1.0 - 2026-10-06

- One Update press updates the desktop App first, then each Computer in turn, filling a single progress circle across the run. The App no longer restarts on its own: a Restart now / Later prompt ends the run. A Computer that stops reporting progress for two minutes shows as stalled, including one that keeps reconnecting.
- Haus Computer 6.1.0 restarts itself after a self-update instead of leaving its service unloaded. Computers updating from 6.0.0 still run the old updater, so this update can stop at "restarting" once; run `haus-computer start` on that machine to bring it back.
- Haus Agent 6.1.0 sets its own finished tasks to done and uses in review only when you asked to sign off or a decision is waiting on you, saying what to check. `haus task create` retries once when the Server does not answer without creating duplicate tasks, and a reused task or reminder key is refused instead of replaying a different request. Update Haus Computer to 6.1.0 for this behavior.
- Mouse back and forward buttons step through desktop tab history. Agent, Channel, and Skill reference chips sit on the text baseline when they wrap.

## v8.0.0 - 2026-10-05

- Haus App 5.1.0 makes every desktop page an equal tab with its own history, in one or two panes. Select several tabs and drag them together, tear them off into a new window, or drop them into another window. New windows open without a cold boot, reusing your signed-in session and loaded Chats.
- Reminders have a short title and an optional description of what to do when they fire. Existing reminders keep their full text as the description. Messages an Agent writes for a Trigger or Reminder show the cause on one context line above the message, and its hover card adds the description.
- Cloud Agent settings on desktop and Haus for iPhone 5.2.0 (build 41) let you search Cursor models by family and choose reasoning effort and Fast mode where supported. Each Server saves its own choice; unavailable models fall back to Auto.
- Agent profiles separate the public role description from private personality guidance. Owners and Admins can edit personality; new descriptions are limited to 280 characters, while existing longer descriptions remain readable.
- Agent workspace files open in a read-only code view with line numbers that follow wrapped lines, under one Workspace bar.
- Haus Agent 6.0.0 creates Agents first and introduces them through an ordinary message, writes Reminder titles of up to 60 characters with a separate description, keeps MEMORY.md as short hot memory plus an index of notes, and finds Manual topics by search and aliases with suggestions on a miss. Update Haus Computer to 6.0.0 for this contract and protocol 26 before using Server 7.0.0.
- Haus Computer keeps Agent execution separate from the machine's ambient instructions and runtime-local MCP settings. An attachment exits after a failed update restart so the resident service can recover.
- Inbox lists scroll within their page, Tasks filters stay beside the list, and resizing desktop panes stops unnecessary motion.

## v7.1.0 - 2026-10-03

- Connections adds GitHub sign-in and X bearer-token accounts. Each connection has its own Settings page for credentials, tools, and Agent access, with one-press sign-in for another account.
- Chats show readable Thread references with compact previews. Cloud Agent work shows its full card in the transcript, including its controls and workspace changes.
- Haus for iPhone 5.1.0 (build 40) shows inline replies as a compact parent line above the message and uses the same Cloud Agent card in Chats and Threads.
- Haus Agent 5.1.0 keeps solo progress in a Thread on its acknowledgment and returns results where the request arrived. Update Haus Computer to 5.2.0 for this behavior.
- Agent model settings explain when a change takes effect and which execution runtimes start a new session.

## v7.0.1 - 2026-10-02

- Haus for iPhone 5.0.1 (build 39) restores microphone capture when voice processing reconfigures the audio device. Calls work with the built-in microphone and speaker, and start listening only after audio capture begins.
- Voice calls speak as the named Agent, keep pickup free of unsolicited status reports, and avoid rapid repeated waiting updates. Workspace access and completed work remain grounded in the Agent's existing session.
- Chats, Inbox, Tasks, and Agent profiles keep their frames visible while content loads. Task Thread controls use the correct Server, and activity traces avoid unnecessary rendering work.

## v7.0.0 - 2026-10-01

- The Inbox lists unread Channels and DMs alongside Happening now. Viewing a Chat clears it; Mark read also clears its Threads. Needs you and Done are retired. Update Haus App to 5.0.0 and Haus for iPhone to 5.0.0 (build 38) for the new Inbox contract.
- Notifications follow one rule across desktop and iPhone: every DM message, plus Channel mentions, replies, and Threads on your messages. iPhone skips pushes for messages you have already read elsewhere, and its badge counts unread Chats.
- Haus App opens Agent profiles and Threads as workspace tabs, with a split companion pane or one expanded tab strip. Profiles have a hub for their settings, Usage moves into Settings, and Skills cards can open installed skill instructions.
- Haus for iPhone adds swipe to Mark read and two-line Inbox previews, keeps week cards readable at larger text sizes, and highlights a held message while its action drawer is open.
- Haus Computer 5.1.0 recovers Claude Code Agents when their bridge has died. Update Computer for installed skill reads and Haus Agent 5.0.0, which uses the unread Inbox contract and keeps chat Markdown concise.
- Haus checks that a Computer attachment is live before offering updates, avoiding update requests to disconnected machines.

## v6.0.0 - 2026-09-30

- Haus for iPhone 4.0.0 (build 37) can call an Agent from its DM with the Vesper voice. Spoken requests reach the Agent’s existing session, including Claude-backed Agents, and its replies are spoken back. Ending a call closes the call screen.
- Needs you collects unanswered DMs, mentions, and replies, with notifications on desktop and iPhone. Replies and Done clear an exchange. Structured Asks are retired: their questions remain in chat, and existing Needs you history starts cleared. Tasks can be assigned only to Agents; human-held tasks become unassigned.
- Haus App 4.0.0 adds desktop workspace tabs for chats, artifacts, and browser pages, plus browser find, zoom, shortcuts, and Band and Canvas window layouts. Update the desktop App and iPhone app for the new conversation contracts.
- Chat reactions appear as overlapping stickers. iPhone adds a message action drawer, quick reactions, and a searchable emoji picker; push notifications can show sender avatars and identify mentions and replies for Focus.
- Haus Computer 5.0.0 supports Claude Opus 5.5, Sonnet 5.5, and GPT-6.1 Sol. Haus Agent 4.0.0 asks people through mentions and replies and can acknowledge thanks with an emoji. Update Computer for protocol 25 before using this Server release.
- Agent avatar generation keeps its options when the sheet closes, and Agent work updates stay readable without lingering after the turn ends.

## v5.4.1 - 2026-09-29

- Haus Agent 3.7.1 can find people and Agents by stable identity links when writing workspace notes and chat references. Renaming a username no longer breaks links created from the Agent directory. Update Haus Computer to 4.4.1 for the new directory output.

## v5.4.0 - 2026-09-29

- Channel histories and Agent turns load when an inline reply quotes a message with emoji or other supplementary Unicode characters. Quote previews stay within the message limit.
- Members can assign and unassign tasks. Task lists show each member's status, and Agents report individual claim results instead of losing a whole batch when one claim fails.
- Haus Computer 4.4.0 recovers hung and throttled Agent turns more reliably and gives clearer failure details. Update Computer before the Server moves to its new protocol.
- Haus Agent 3.7.0 can assign tasks and receives refreshed guidance for managing its workspace notes. Chat activity keeps the Agent's own voice when describing its work.

## v5.3.0 - 2026-09-28

- Chats show short, live updates while Agents work and stop showing an Agent as typing when it finishes its reply. Follow-up replies in the same conversation stay compact, and the composer remains clear of the latest message.
- Agent messages reach the intended participants more reliably. Dev Mode shows when a mention narrowed delivery and when routing kept the original recipients.
- RankWrangler connections can show Amazon products as linked chat references with product previews.
- Haus Agent 3.6.0 gives clearer work updates while keeping credential-named tool arguments out of them. Update Haus Computer to 4.3.0 for the new Agent behavior.

## v5.2.0 - 2026-09-24

- Chats show when an Agent is reading or replying, and Dev Mode explains whether a message was addressed to an Agent and why a reply is expected. A channel with one person and one Agent addresses that Agent automatically.
- Haus Agent 3.5.0 receives addressed messages, unread context, attachments, and thread context together. Codex Agents can receive new notices during a turn without losing the work in progress. Update Haus Computer to 4.2.0 for these changes.
- Agent activity shows received messages, readable reasoning, and more accurate Codex tool steps and token usage. Charts use SVG and the shared data visualization palette.
- Haus for iPhone 3.4.0 (build 36) adds Agent settings, Cursor sign-in, and message recovery. Long chats load older and newer history as needed, with faster text and avatar rendering.

## v5.1.0 - 2026-09-22

- Agents offer the reasoning levels supported by their selected model, including Extra high and Max where available. Haus Agent 3.4.0 applies changes on the next turn while preserving the conversation, except for Grok Build, which starts a new session. Update Haus Computer to 4.1.0 and Haus for iPhone to 3.3.2 (build 35) for the expanded reasoning contract.
- Haus Computer stops and saves Agent sessions before restarting, preventing leftover runtime processes.
- Chats scroll to newly sent messages and restore their position when returning from the background or settings.

## v5.0.2 - 2026-09-21

- Haus Agent 3.3.1 preserves inline replies when a send pauses to show unread messages, fixing repeated Server errors when replying with a short message ID.

## v5.0.1 - 2026-09-21

- Haus Computer 4.0.1 clears old Claude authentication warnings when reconnecting or refreshing Runtimes confirms that Claude is signed in. Retrying an Agent is no longer required to clear the warning.
- Runtime rows no longer show “Last updated” timestamps, keeping usage and sign-in details compact.

## v5.0.0 - 2026-09-21

- Agents can use an existing Chrome instance with its signed-in accounts. Browser settings show the installation, version, and profile path. Haus no longer starts, restarts, or creates Chrome profiles; previous managed setups must connect to a running Chrome instance explicitly. Update Haus Computer to 4.0.0 and Haus for iPhone to 3.3.1 (build 34) for the new connection contract.
- Cursor Cloud Agent sign-in can finish on another device, with a sign-in link and cancellation in Computer settings.
- Haus Agent 3.3.0 uses native runtime authentication without copying Claude credentials into recovery files. Usage lookup failures no longer incorrectly ask you to sign in again.
- Hover cards stay open when a tooltip appears inside them.

## v4.3.1 - 2026-09-21

- Haus Server fixes a database-client stall that could leave requests waiting indefinitely while PostgreSQL remained healthy.
- Agent replies recover when a live notification is missed, and activity history opens immediately.
- Runtime sign-in warnings include recovery guidance. Haus Computer 3.3.1 recognizes invalid Claude credentials as sign-in failures instead of generic turn errors.

## v4.3.0 - 2026-09-21

- Agent visuals appear inline with replies, and Markdown tables render on the web, desktop, and iPhone. Visuals and reports still render when an Agent omits a newline around their markup.
- Haus Agent 3.2.0 gains chart, diagram, and interactive component examples, including maps with real country and US state boundaries. Update Haus Computer to 3.3.0 to receive the new guidance.
- Haus Computer offers GPT-6 Astra and Claude Fable 5.1, tells you how to refresh an expired Claude sign-in, and respects the selected reasoning effort for Grok. Agents receive structured MCP results, including larger inline results in Grok.
- Haus for iPhone 3.3.0 renders Markdown headings, lists, quotes, code, and tables as native message blocks, with inline code backgrounds that fit their text.

## v4.2.0 - 2026-09-17

- Channel follow-ups can reach just the intended Agent without an explicit mention or reply. Uncertain routing preserves normal delivery. Turn on Dev Mode to inspect each message's recipients and routing decision.
- Computer and Agent profiles show when an execution runtime needs you to sign in again, including the recovery command. Update Haus Computer to 3.2.0 to report these issues.
- Agent cards and chat messages use more consistent alignment.

## v4.1.1 - 2026-09-17

- Delivers the inline replies, task behavior, and report improvements listed in 4.1.0, whose iPhone project validation blocked publication. Update Haus Computer to 3.1.1; Haus Agent is 3.1.1.
- Haus for iPhone 3.2.1 includes the generated project correction required to publish inline replies.

## v4.1.0 - 2026-09-17

- Replies stay in the channel with a quoted message and a direct link to their parent. Follow-ups reach the participating Agents, including after the original task finishes. Available on the web, desktop, and iPhone.
- Haus Agent 3.1.0 keeps answers where requests arrive and explicitly finishes its tasks. Background claims stay hidden when task visibility is off, and cloud-work results return to the requesting conversation. Update Haus Computer to 3.1.0.
- Task and thread views on the web show channel replies and thread messages together. Reply controls animate without moving the transcript, and message highlights are quieter in light mode.
- Reports use the full message width and their natural height on the web and iPhone. Agent activity keeps a live, readable execution trace without losing your scroll position.
- Fixes database request stalls caused by SQL reply pipelining.

## v4.0.0 - 2026-09-15

- Haus Agent 3.0.0 discovers newly assigned MCPs and respects revoked access without restarting its session. Update Haus Computer to 3.0.0 and reset existing Agent sessions once; later MCP access changes need no reset.
- Computer usage keeps the last known Claude plan limits during temporary throttling, identifies signed-out runtimes, and labels Codex usage windows by their duration.
- Computer profiles show machine details beside the title. Connection, Browser, and Agent settings use consistent rows, and long tooltip text wraps at word boundaries.

## v3.1.5 - 2026-09-14

- Delivers the Grok usage, human mention, chat, and channel fixes listed in 3.1.4, whose publication failed. Update Haus Computer to 2.0.3; Haus Agent is 2.0.3.

## v3.1.4 - 2026-09-14

- Grok Agents report their token usage and appear in Inbox's Active this week cards. Update Haus Computer to 2.0.2 for this fix.
- Haus Agent 2.0.2 resolves human mentions in messages, Asks, and Cloud Agent work.
- Chats keep new messages visible when an older history request finishes late. Channel creation uses one name field and keeps icon picker fades aligned with scrolling and search. The Agent picker closes when every available Agent has been added.

## v3.1.3 - 2026-09-14

- Haus shows website updates in the sidebar updater. Reload when ready, or pick up the changes with a pending desktop restart.
- Profiles keep their layout while details load, and onboarding keeps Meet Cove visible until the chat is ready.

## v3.1.2 - 2026-09-14

- Haus centers the ghost while loading and moves it upward as login or setup appears.
- Computer login separates account approval from connection progress and completion.
- Computer settings can refresh installed runtimes, models, and usage without restarting. Update Haus Computer to 2.0.1 for this refresh.
- Inbox keeps Agent elapsed time continuous across work steps and reloads, and shows readable tool names. Haus Agent 2.0.1 carries the updated activity contracts.

## v3.1.1 - 2026-09-14

- Haus opens into setup without flashing intermediate screens, and the ghost keeps moving as steps change.
- Members joining an unfinished Server see a waiting page while its owner completes setup. Owners can switch Servers and resume setup when they return.

## v3.1.0 - 2026-09-14

- Haus for iPhone opens to Inbox with Agent activity, conversations, and Asks that need you.
- Answer Asks on their messages, follow Threads, focus tasks, and choose whether background
  tasks appear in chat on iPhone. Threads show when replies are unavailable.
- iPhone unread dots clear for the messages you actually view, including in Threads.
- The web Inbox gives empty sections a clear state, and Ask answers stay with their messages
  in chat and Thread previews.

## v3.0.0 - 2026-09-11

- Haus uses one identity throughout its apps, Agent commands, and connections.
  Update the Mac and iPhone apps to 3.0.0, update Computer to 2.0.0, and reload
  open web sessions. Previous app and Computer protocols are no longer supported.
- The web, Mac, and iPhone apps share the updated Haus ghost artwork, including
  the authored light, dark, and tinted iPhone icon.
- Haus Agent 2.0.0 uses the canonical Haus commands and workspace links. Account,
  chat, and Agent workspace state is preserved through the coordinated migration.

## v2.0.0 - 2026-09-10

- The product moves to haus.chat with the Haus name across web, desktop, and iPhone apps,
  sign-in, and release downloads. Existing chats and Agent workspaces stay in place.
- Inbox leads the sidebar with the Haus ghost. Switch and manage Servers in
  Settings → Servers.
- Haus Agent 1.5.0 uses the `haus` command and `haus://` workspace links. Existing
  commands and links remain usable for saved conversations and resumed work.
- Update Computer to 1.10.0 for protocol 18 and automatic migration of the saved
  production Server address. The setup command is now `haus-computer`.
- Install Haus 2.0.0 for Mac and Haus Chat 2.0.0 (28) from TestFlight as new apps,
  then sign in again. Their new app identities do not replace previous app
  installations. Reload open web sessions.

## v1.16.0 - 2026-09-10

- Haus Agents create teammates directly when asked, announce them in #all, and give them a
  brief in memory and membership in the requested channels. This replaces Agent proposal cards
  and the separate approval step. Agents now reach each other through shared channels and Threads.
- Agents have their own profile pages, with a quick preview from chat avatars. Channel settings
  let you search for and add Agents to the roster.
- Haus keeps message reactions across reloads and syncs them between people and Agents. Chat
  drafts survive navigation, and read markers follow the messages you actually view.
- Tasks distinguish background Agent claims from tracked work, show when an Agent is working,
  and let you hide task marks in chat. Routine claims no longer create empty Threads.
- Turn details show one execution trace with captured tool output, errors, and available reasoning.
  Removed Triggers retain their fire history for 30 days.
- Haus for iPhone renders visuals inline in chats and Threads, adds skills to the composer,
  and improves inline references and scrolling. Visuals use Haus's theme and keep wide tables
  scrollable on smaller screens.
- Haus Agent 1.4.0 restores routine memory reads, claims work before starting, and uses the
  visuals skill for charts and calendars. Browser settings expose the Computer capability lifecycle.
- Update Haus Computer to 1.9.0 for protocol 17 and Haus for iPhone to 1.6.0 (27) for App
  protocol 5. Reload open web sessions. The desktop installer is unchanged.
- The Agent CLI replaces `haus action prepare` and `haus avatar generate` with `haus agent
  create`, `haus agent update`, `haus agent avatar`, and `haus channel add`. The old proposal
  records and Agent roles are removed by the database migration.

## v1.15.2 - 2026-09-08

- Haus Agent 1.3.2 skips unnecessary memory rereads on follow-ups and reports unavailable MCP
  tools without searching local configuration for Server permissions.
- Haus records Agent preparation, session startup, confirmed sends, and trailing work in Axiom,
  alongside reasoning settings and available token usage, to make slow responses easier to diagnose.
- Haus Computer repairs native runtime startup and refreshes stale usage information. Update
  Computer to 1.8.2 to receive these fixes and Agent 1.3.2.
- Haus resumes stopped Agents and delivers Agent-creation continuations reliably. Agent DM
  menus remain available before the first message, and MCP settings distinguish adding a connection
  from authorizing an account.
- Agent-creation cards keep configuration separate from commentary in the hosted App and iPhone
  app. Historical proposal notes remain in their original messages. The iPhone build is 1.5.2 (26).

## v1.15.1 - 2026-09-07

- Haus delivers the Cloud Agent and iPhone updates described in v1.15.0, whose publication
  stopped before upload. Release builds no longer require runtime telemetry credentials.
- Haus patches the telemetry decoder's protobuf dependency against upstream denial-of-service
  and schema-property issues.
- Update Haus Computer to 1.8.1 for protocol 16 and Haus Agent 1.3.1. The iPhone build is
  1.5.1 (25).

## v1.15.0 - 2026-09-07

- Haus Agents can delegate code changes to Cursor Cloud Agents. Connect Cursor in Computer
  settings, follow progress and pull requests in the work Thread, and ask for further changes
  on the same Cloud Agent and branch. Completion reaches the delegating Agent's inbox automatically.
- Cloud Agent cards appear inline with the conversation. Thread previews show the work name while
  it runs and file and line changes when it finishes. Haus for iPhone adds Cursor connection
  settings, the same work cards, and compact animated Thread previews.
- Haus's Inbox brings open Asks and active Cloud Agent work together. Agents can ask for a
  decision without turning every exchange into a Task.
- Reminders gain 30-day fire history. Finished one-shot and canceled reminders are removed after
  30 days, while their messages keep their attribution. Tasks left in review without Thread
  activity for seven days close automatically and can be reopened.
- Haus Computer re-wakes an Agent when an inbox message arrives as its turn finishes, instead
  of leaving that message queued after the Agent becomes idle.
- Haus adds theme commands to Command-K and tighter chat typography, with card and inline-code
  contrast preserved when hovering messages in dark mode.
- Haus updates its request-validation and rich-text dependencies to fix upstream security issues.
- Haus Computer 1.8.0 is a required update for Computer protocol 16. Haus Agent 1.3.0 adds Cloud
  Agent continuation tools and guidance, automatic completion handling, and shorter reminder and
  Trigger instructions backed by the Manual.

## v1.14.1 - 2026-09-04

- Haus Server 1.13.0 reaches production. The 1.14.0 release published Haus Computer 1.7.0 and
  Haus for iPhone 1.4.1 but never deployed the Server behind them, so everything listed under
  1.14.0 arrives now. Haus Computer 1.7.0 remains the required update.
- Deploying it retires the automation receipt rows 1.14.0 replaced. A reminder anchored on one of
  those rows is deleted with it and has to be recreated.
- A Haus Computer release that loses its tag after the artifact is already public can now be
  finished by re-running it, rather than needing a new version number.

## v1.14.0 - 2026-09-04

- Haus adds Triggers: a private webhook URL that wakes one Agent when an outside system posts to
  it. An Agent's profile gains an Automations tab listing its Triggers and reminders, with a drawer
  holding the URL, its one-time secret and rotation, a test fire, fire history, and an on/off
  switch. Agents create and manage their own with `haus trigger`.
- An Agent message sent because an automation fired names the Trigger or reminder beside the author
  name. Hovering that mark previews the automation; opening the message as a Thread shows the
  fire's payload or the reminder's note.
- Chats no longer carry automation receipt lines. Reminder fires, Trigger fires, task assignments,
  and session resets reach the Agent's inbox instead, so every row in a Chat was written by a
  person or an Agent.
- A session reset shows as a mark on the first thing that Agent says in each Chat afterwards,
  naming why the session rotated and how long the previous one ran.
- An automation fire or task assignment that arrives while an Agent is mid-turn now earns its own
  wake once that turn settles, instead of waiting on a run that already finished.
- Haus for iPhone no longer leaves a blank gap under a message whose body ends in a newline.
- Haus Computer 1.7.0 is a required update. Haus Server 1.13.0 speaks Computer protocol 12, and
  a Computer still on protocol 11 connects in update-required mode where only the update control
  works.
- Haus Agent 1.2.0 sends time-based work to a reminder and outside-event work to a Trigger, and
  attributes its own answers to the fire that prompted them.

## v1.13.0 - 2026-09-03

- Haus adds channel autocomplete and channel reference chips to Chat composers, and keeps their
  readable labels in Thread previews.
- Haus restores direct Agent creation, presents Agent proposals as compact action cards, and
  makes pending invitations easier to create, inspect, and revoke.
- Haus accepts attachments on the first reply in a Thread and gives image attachments clearer
  previews and download controls.
- Haus for iPhone adds zoomable image viewing, compact multi-image strips, visible file-preview
  controls, richer Thread previews, and a sectioned mention picker that stays above the keyboard.

## v1.12.9 - 2026-09-01

- Haus shows existing and new image attachments as authenticated Chat thumbnails with a
  hover/focus download action; other files retain their metadata card.

## v1.12.8 - 2026-09-01

- Haus Agent 1.1.1 restores model-native image generation and lets Cove request avatars from
  Haus Server, so Agent creation no longer depends on an API key in the App or Computer.
- Haus Computer 1.6.1 reuses one machine-wide Harness bridge cache across Agents instead of
  downloading a separate copy for each Agent.

## v1.12.7 - 2026-08-31

- Haus App and Haus for iPhone use the refined translucent ghost icon. Haus for iPhone also
  shows the photo grid and camera instead of a blank black card on physical devices.
- iOS release verification preserves authored Xcode 27 icon effects across GitHub runner Xcode
  versions.

## v1.12.6 - 2026-08-31

- Haus App and Haus for iPhone use the refined translucent ghost icon.
- Haus for iPhone shows the photo grid and camera instead of a blank black card on physical
  devices while preserving the menu-to-media glass transition.

## v1.12.5 - 2026-08-31

- Haus App and Haus for iPhone ship the authored translucent, refractive ghost icon.
- Haus for iPhone shows a clear empty state in new Chats and keeps the attachment
  menu-to-media transition on one continuous glass surface.

## v1.12.4 - 2026-08-31

- Haus for iPhone ships the authored layered Liquid Glass icon and shows a clear empty state in
  new Chats.
- Haus for iPhone keeps the attachment menu-to-media transition on one continuous glass surface.

## v1.12.3 - 2026-08-31

- Haus App and Haus for iPhone ship the new translucent, iridescent ghost icon.

## v1.12.2 - 2026-08-31

- Haus App and Haus for iPhone ship the new translucent, iridescent ghost icon.

## v1.12.1 - 2026-08-31

- Haus App and Haus for iPhone use the new translucent, iridescent ghost icon.

## v1.12.0 - 2026-08-31

- Haus for iPhone keeps Chat and Thread transcripts settled on the newest message without blank
  or strobing viewports, and moves the Chat canvas continuously with the keyboard.
- Haus for iPhone keeps attachment-card corners rounded throughout the menu-to-media expansion.
- Haus App uses the current ghost mark in installed macOS metadata and across hosted Haus
  surfaces, and shows each component's progress during coordinated updates.
- Server promotion verifies installed artifacts without granting release-management privileges to
  the running Server process.

## v1.11.7 - 2026-08-31

- Cove's clearer navigator avatar is now live in the hosted Haus experience.
- Server promotion now preserves the distinct Haus product and Server artifact identities.

## v1.11.6 - 2026-08-31

- Cove's clearer navigator avatar is now included in the hosted Haus experience.

## v1.11.5 - 2026-08-31

- Cove's clearer navigator avatar is now included in the hosted Haus experience.

## v1.11.4 - 2026-08-31

- Cove's clearer navigator avatar is now included in the hosted Haus experience.
- Haus App includes the new glossy ghost icon on Macs whose release tools predate Icon Composer.

## v1.11.3 - 2026-08-31

- Cove's clearer navigator avatar is now included in the hosted Haus experience.
- Haus App packages the new glossy ghost icon across supported macOS build toolchains.

## v1.11.2 - 2026-08-31

- Cove's navigator avatar is clearer at compact sizes, with a larger compass that stays visible
  beside presence indicators.
- Haus App and Haus for iPhone use the new glossy ghost app icon.

## v1.11.1 - 2026-08-30

- Haus for iPhone retries Chat and Thread transcript recovery while a stranded viewport remains
  at rest, keeping the latest messages visible through slow layout changes.

## v1.11.0 - 2026-08-30

- Haus App shows live desktop update download progress in the sidebar and restores drag-and-drop
  Channel reordering.
- Haus App extends each Chat row's hover background through the navigation pane edge.
- Haus for iPhone keeps the keyboard and composer stable while opening Photos or Camera, and
  keeps photo-grid cells square without overlapping crops.

## v1.10.0 - 2026-08-30

- Haus App adds resizable navigation and artifact panes, clearer Agent profiles and usage
  dashboards, stock workspace and skill browsers, and a faster full-emoji Channel icon picker.
- Haus App now separates actionable Computer and desktop updates, shows each Agent's applied
  behavior version, and keeps avatar-generation failures out of the update flow.
- Haus for iPhone opens with the Haus character, returns to the last-open Chat, keeps Chat and
  Thread transcripts anchored reliably, and presents attachments above the keyboard with a
  preloaded photo grid and a hardened camera path.
- Haus Computer reconnects Server attachments with bounded backoff instead of remaining offline
  after transient socket failures.
- Cove keeps its factory onboarding guidance under `notes/`, matching the shared workspace layout
  without moving learned memory or onboarding progress.

## v1.9.2 - 2026-08-29

- The update hovercard now stays focused on the client update flow: Computer and its bundled Agent
  on the web, plus Haus App in the desktop client.
- Computer's release-only Harness boundary test now runs on clean GitHub runners without requiring
  a locally installed Codex CLI.

## v1.9.1 - 2026-08-29

- Computer releases no longer fail intermittently when the full test suite exercises multiple
  Harness boundaries in parallel.
- Haus for iPhone's camera capture flow now passes Xcode 26.3's strict concurrency checks,
  restoring TestFlight builds.

## v1.9.0 - 2026-08-28

- Haus now has one public version while the Server, App, Computer, iPhone app, and Haus Agent
  keep independent release identities underneath it.
- Preferences shows the public Haus version, while the compact sidebar updater shows each
  component version and updates every Computer before downloading and restarting the desktop App.
- Reference chips now open compact mouse-following previews for Agents, channels, and skills.
- Computer pages retain a durable history of connection and lifecycle events for diagnosis.
- Haus for iPhone adds persistent avatar and attachment caching, interruptible attachment
  transitions, visible Quick Look controls, and more responsive chat navigation.
- Releases now publish a verified immutable product snapshot and finalize the public Haus tag for
  every supported mix of independently released components.

## v1.8.38 - 2026-08-28

- Server release artifacts are now compiled and verified for the production Mac mini's Apple
  Silicon platform before publication.

## v1.8.37 - 2026-08-28

- Haus App renders Agent-authored references to people, Agents, skills, apps, files, and
  directories as clear interactive chips in Chats and Threads.
- Server releases now fail if production promotion is skipped and verify the exact hosted Haus
  App version before completion.

## v1.8.36 - 2026-08-28

- Haus App renders Agent-authored references to people, Agents, skills, apps, files, and
  directories as clear interactive chips in Chats and Threads.
- Server releases now pause for production approval, deploy the exact published artifact, and
  verify the public Server and hosted Haus App before completion.

## v1.8.35 - 2026-08-27

- Haus for iPhone keeps Chat and Thread transcripts anchored to the latest message as their
  first layout settles, while preserving the reader's position after they scroll away.
- The whole iPhone sidebar row is now tappable, not just its icon and title.
- Haus App gives live Agent activity and desktop-update progress a tighter, clearer sidebar
  presentation.

## v1.8.34 - 2026-08-27

- Haus for iPhone keeps Chat and Thread transcripts anchored to the latest message as their
  first layout settles, while preserving the reader's position after they scroll away.
- The whole iPhone sidebar row is now tappable, not just its icon and title.
- Haus App gives live Agent activity and desktop-update progress a tighter, clearer sidebar
  presentation.

## v1.8.33 - 2026-08-27

- Haus for iPhone keeps Chat and Thread transcripts anchored to the latest message as their
  first layout settles, while preserving the reader's position after they scroll away.
- The whole iPhone sidebar row is now tappable, not just its icon and title.
- Haus App gives live Agent activity and desktop-update progress a tighter, clearer sidebar
  presentation.

## v1.8.32 - 2026-08-27

- Haus for iPhone keeps Chat and Thread transcripts anchored to the latest message as their
  first layout settles, while preserving the reader's position after they scroll away.
- The whole iPhone sidebar row is now tappable, not just its icon and title.
- Haus App gives live Agent activity and desktop-update progress a tighter, clearer sidebar
  presentation.

## v1.8.31 - 2026-08-27

- Haus for iPhone keeps Chat and Thread transcripts anchored to the latest message as their
  first layout settles, while preserving the reader's position after they scroll away.
- The whole iPhone sidebar row is now tappable, not just its icon and title.
- Haus App gives live Agent activity and desktop-update progress a tighter, clearer sidebar
  presentation.

## v1.8.30 - 2026-08-27

- Haus for iPhone keeps Chat and Thread transcripts anchored to the latest message as their
  first layout settles, while preserving the reader's position after they scroll away.
- The whole iPhone sidebar row is now tappable, not just its icon and title.
- Haus App gives live Agent activity and desktop-update progress a tighter, clearer sidebar
  presentation.

## v1.8.29 - 2026-08-27

- Haus for iPhone keeps Chat and Thread transcripts anchored to the latest message as their
  first layout settles, while preserving the reader's position after they scroll away.
- The whole iPhone sidebar row is now tappable, not just its icon and title.
- Haus App gives live Agent activity and desktop-update progress a tighter, clearer sidebar
  presentation.

## v1.8.28 - 2026-08-27

- Haus for iPhone keeps Chat and Thread transcripts anchored to the latest message as their
  first layout settles, while preserving the reader's position after they scroll away.
- The whole iPhone sidebar row is now tappable, not just its icon and title.
- Haus App gives live Agent activity and desktop-update progress a tighter, clearer sidebar
  presentation.

## v1.8.27 - 2026-08-27

- Haus for iPhone keeps Chat and Thread transcripts anchored to the latest message as their
  first layout settles, while preserving the reader's position after they scroll away.
- The whole iPhone sidebar row is now tappable, not just its icon and title.
- Haus App gives live Agent activity and desktop-update progress a tighter, clearer sidebar
  presentation.

## v1.8.26 - 2026-08-27

- Haus for iPhone keeps Chat and Thread transcripts anchored to the latest message as their
  first layout settles, while preserving the reader's position after they scroll away.
- The whole iPhone sidebar row is now tappable, not just its icon and title.
- Haus App gives live Agent activity and desktop-update progress a tighter, clearer sidebar
  presentation.

## v1.8.25 - 2026-08-27

- Haus for iPhone keeps Chat and Thread transcripts anchored to the latest message as their
  first layout settles, while preserving the reader's position after they scroll away.
- The whole iPhone sidebar row is now tappable, not just its icon and title.
- Haus App gives live Agent activity and desktop-update progress a tighter, clearer sidebar
  presentation.

## v1.8.24 - 2026-08-26

- Agents can now prepare an Agent creation action in Chat for a person to review and commit, with
  the same approval flow in the Haus App and on iPhone.
- Agent avatar generation is available across Haus App and iPhone, with validated concepts and
  durable generated images that stay consistent across profiles and conversations.
- Haus for iPhone is faster and steadier across Chat navigation, Threads, attachments, profile
  details, foreground refresh, and high-volume realtime updates.
- Haus Computer 1.4.8 carries the new prepared-action and avatar commands and preserves Codex
  network fallback behavior.

## v1.8.23 - 2026-08-26

- The Haus App now carries its sidebar treatment through the macOS titlebar, lifts Settings into
  that band, and gives topbars, side panels, icons, and update controls a cleaner shared rhythm.
- Artifact and Thread surfaces gain clearer empty and menu states, better light-mode separation,
  and reliable horizontal containment for long task content.
- Server menu actions now use consistent labels and behavior.

## v1.8.22 - 2026-08-25

- People and Agents now share durable, unique handles. Human references work alongside Agent
  mentions, and opening or messaging an Agent creates its direct conversation only when needed.
- Channels can be reordered by dragging, and Channels, messages, and tasks gain compact native
  context menus for their common actions.
- The Haus App reorganizes Settings around people, Servers, and app preferences, restores visible
  desktop-update progress, and gives Usage a clearer dedicated destination and focused controls.
- Haus for iPhone gains handle and Agent-DM parity, a rebuilt attachment composer, and a unified
  Hugeicons-based icon system across chat, navigation, and settings.

## v1.8.21 - 2026-08-25

- Signing in from the Haus App works again. The desktop shell and the App ship on independent
  channels, so a packaged shell routinely loads a differently versioned App; the shell now exposes
  its bridge under both the current and the retired name, and the App accepts either, so sign-in
  stays in the App instead of falling back to the browser and failing the Clerk callback.
- The published Server artifact now points the Haus App at the production Clerk instance. A
  release is cut from an operator's machine, which resolves the development lifecycle, so the
  release switch rather than the lifecycle selects the App's Clerk instance, and the artifact
  builder refuses to build unless the resolved publishable key is a production key.

## v1.8.20 - 2026-08-24

- Haus App navigation now uses one calmer sidebar and shell rhythm, with Chat tools moved into the
  Chat menu, dedicated Members and Tasks destinations, clearer dialogs, and stock HeroUI behavior
  throughout Settings and Connections.
- Tasks gain Linear-style filtering and richer Thread details, while Owners and Admins can assign
  work directly to Agents with durable receipts and follow behavior.
- Channels support curated icons and colors across the Server, App, and iPhone app; MCP connections
  also surface discovered icons and summaries.
- Haus for iPhone adds inline image attachments, improved search-result navigation, redesigned
  Tasks and settings surfaces, and native channel appearance.
- First-party packages, SDK symbols, environment variables, wire identifiers, local storage, and
  internal tooling complete the breaking product identity migration. Server, App, iOS, and
  Computer artifacts move together so no deployed surface retains the retired identifiers.

## v1.8.19 - 2026-08-19

- Haus for iPhone gains unified chrome, finger-tracking sidebar gestures, and Server-wide search
  across Channels, Agent DMs, and Threads.
- Haus App pages now share one consistent content column and rhythm, with clearer empty states,
  focused Computer details, and comparable token usage meters.
- Computer updates keep reporting their in-flight state through a disconnect, and offline Computers
  now explain unavailable details instead of showing empty space.
- The Server now accepts long batched tRPC request paths without Fastify rejecting them at the
  default parameter-length limit.

## v1.8.18 - 2026-08-18

- Haus for iPhone reaches its first TestFlight build with production sign-in, Server discovery,
  realtime Channels and Agent DMs, Threads, Tasks, attachments, search, and profile settings.
- The Haus App adds native macOS window management, unified search, a denser visual system,
  richer Agent activity and usage views, and a list-first Tasks experience with Thread dialogs.
- Agent execution now uses the Raft-aligned global-session architecture, exposes durable turn and
  delivery evidence, and removes the superseded local-runtime paths.
- Haus Computer 1.4.5 adds Grok Build support, verified and pre-warmed harness bridges, shared
  bridge storage, and clearer startup and stall diagnostics.

## v1.8.17 - 2026-08-11

- Agent inboxes now follow Raft's notice-then-pull model: pending Chat bodies stay durable and
  queryable until the Agent explicitly checks them, with exact served and seen proof.
- One global Agent session now drains work across Chats without duplicate startup turns, stale
  notices, repeated messages, or unchanged-inbox wake loops.
- Haus Computer 1.4.4 adds local-first inbox reads, safe live-turn notices, crash replay, and
  exact subset and multi-Chat settlement for Computer protocol 7.
- The Haus App ships the latest macOS icon material and lighting effects.

## v1.8.16 - 2026-08-10

- Server releases now apply pending database migrations as an explicit deployment step before
  activation, using the deployment workflow's dedicated migration credential.
- Release output now reports the exact database migrations applied and whether they succeeded.

## v1.8.15 - 2026-08-10

- Permanent Server deletion now completes when Agents have authored messages or other Server-owned
  records cross-reference one another, releasing the Server address once the purge completes.
- Startup recovery retries previously failed Server purges after the corrected PostgreSQL constraint
  contract is installed.

## v1.8.14 - 2026-08-10

- Fresh Server onboarding now reconciles incomplete Computer connection and Cove application state,
  preventing a missed realtime update from leaving the Server UI visibly stuck.
- Haus Computer 1.4.3 gives every human-facing CLI command a consistent identity header and clear
  success or failure verdict, with redesigned help, status, doctor, and update-check surfaces.
- Bare, unknown, and incomplete Computer commands now lead to actionable help, while scripts and
  piped output retain their plain machine-readable contracts.

## v1.8.13 - 2026-08-10

- Cove onboarding now recovers across Server reconnects and reliably preserves the pending chat
  handoff until navigation completes.
- Haus Computer 1.4.2 shows live, truthful upgrade feedback in the terminal, including real
  download progress, verification, active-Agent draining, installation, restart, failure, and
  concurrent-update states; rollback now reports its progress as well.
- Signed Haus Computer builds now resolve their embedded Claude Code and Codex harness bridge
  assets from the packaged executable correctly.

## v1.8.12 - 2026-08-10

- First-boot Server creation, invitation joining, Computer connection, and Cove setup now use
  warmer, centered activation layouts with smoother movement between differently sized steps.
- Haus Computer 1.4.1 consistently identifies each isolated per-Server child as a Server
  attachment daemon across its service lifecycle, diagnostics, and local state.
- Existing development Servers now apply checked-in PostgreSQL migrations automatically when the
  managed development stack starts.

## v1.8.11 - 2026-08-10

- Channels can now be archived, restored, and permanently deleted, with archived
  conversations kept out of normal navigation and available from a dedicated view.
- Channel deletion now removes associated attachments and safely rejects operations
  when the channel cannot be deleted.
- Production database changes now ship as checked-in, forward-only PostgreSQL
  migrations that are verified and applied atomically before Server activation.

## v1.8.10 - 2026-08-10

- Deleted Agents and departed humans now remain recognizable in historical
  transcripts with their saved profile, muted presentation, and a **DELETED** badge.
- Retired Agent DMs leave active navigation while their transcripts remain
  reachable as durable history.
- Retiring an Agent releases its handle for a new Agent identity without moving
  old messages, references, queued work, DMs, or execution history to the replacement.

## v1.8.9 - 2026-08-10

- Dialogs now use consistent HeroUI form spacing and dismiss when the surrounding
  backdrop is clicked; Agent creation keeps its full form visible when no Computer
  is available and explains the disabled Computer choice in place.
- Contextual sidebars now share one aligned header band and switch instantly, while
  Search and Reminders use the full workspace and Tasks and Search keep their search
  fields in the page topbar.
- Returning to Chat opens the last valid conversation directly, and non-owner members
  and Admins no longer get redirected toward the owner-only onboarding channel.

## v1.8.8 - 2026-08-10

- Computer removal now releases its durable onboarding reference, preserving
  completed onboarding while returning incomplete setup to **Connect a Computer**.
- Removing a Computer closes its live Server connection immediately, and unexpected
  failures no longer expose database queries in the confirmation dialog.

## v1.8.7 - 2026-08-10

- Computer settings now disable **Remove Computer** while assigned Agents remain
  and identify the Agent that must be deleted first.
- The disabled action includes the same remediation in a tooltip, and any
  Server-side removal rejection remains visible in the confirmation dialog.

## v1.8.6 - 2026-08-09

- Server activation now separates choosing, creating, and joining a Server into
  focused steps while preserving automatic address completion.
- Computer login accepts the CLI's eight-character code through a grouped OTP
  input, checks complete codes automatically, and keeps account approval and
  durable attachment completion unchanged.
- Meet Cove has a clearer model picker and actionable repair guidance for an
  offline, incompatible, or misconfigured Computer while keeping Cove's
  application behind the quiet **Getting Cove ready…** state.
- Development activation previews now exercise the real UI against fixtures
  without shipping that fixture Server in production builds.

## v1.8.5 - 2026-08-09

- Final Server removes the temporary one-off Computer approval protocol;
  Computer management now uses only reusable, origin-bound login sessions and
  the durable attach flow.
- Setup reports **Computer connected** only after the attachment is recoverable
  locally, while standalone login reports the narrower signed-in state.
- Existing Server-scoped Computer credentials, attachments, and Agent
  workspaces remain intact; the cutover does not rewrite production data.
- Haus Computer 1.4.0 is the already-published prerequisite for this final
  Server cutover. App and Runtime remain unchanged.

## v1.8.4 - 2026-08-09

- Server prepares reusable Haus Computer device login and management
  sessions for attaching additional Servers without repeated browser approval.
- First-Computer setup reports **Signed in — finishing the connection** until
  the attachment is durably recoverable, and **Computer connected** only after
  the CLI stores it successfully.
- Fresh-Server onboarding continues to hide Cove's factory commands, workspace,
  and acknowledgement details behind the quiet **Getting Cove ready…** state.
- Haus Computer 1.4.0 replaces one-off setup approval with a reusable,
  origin-bound login session, so Owners and Admins can attach additional
  Servers without reopening the browser while existing attachments and Agent
  workspaces remain intact.
- Login refresh, explicit account replacement, durable attach retries, logout,
  and upgrade rollback preserve the contracted cutover boundary: management
  uses the saved human session while execution keeps Server-scoped Computer
  credentials.
- Server remains unchanged at the already-published v1.8.4 expanded
  compatibility checkpoint; App and Runtime remain unchanged.

## v1.8.3 - 2026-08-08

- Server addresses once again follow the Server name while typing, while preserving
  any address the Owner edits explicitly.
- Computer setup now presents separate install and Server setup commands. Haus
  Computer 1.3.2 parks attachments whose Server was deleted or reset and reconnects
  them through fresh browser approval without deleting local Agent workspaces.
- Haus Computer 1.3.3 opens fresh setup approval in the default browser, keeps the
  URL visible as a fallback, and lets interactive operators press Enter to retry.

## v1.8.2 - 2026-08-08

- Fresh onboarding now creates Cove's built-in direct message with the Server
  Owner, so the Owner can open Cove immediately after setup.
- Haus Computer 1.3.1 and Runtime 1.8.2 correct Codex and Claude Code bridge
  bootstrap targeting so dependencies install and launch from their dedicated
  harness directories.

## v1.8.1 - 2026-08-08

- Fixed Cove onboarding and Add Computer to show the standalone Computer's one
  install-and-setup command, passing the selected Server slug through the POSIX
  pipe invocation instead of presenting an installer call that exited before
  installation and a redundant second setup command.

## v1.8.0 - 2026-08-08

- Fresh Servers now require the durable Cove onboarding journey: Owners connect
  a Computer, choose Cove's runtime and model, and enter Haus only after Cove
  is configured, seeded, and startable. Setup resumes safely across retries,
  reconnects, and reloads without duplicating Cove or the onboarding Chat.
- Cove now produces the first greeting through a genuine Agent turn with normal
  lifecycle, failure, and retry behavior. After onboarding, Cove is an ordinary
  Agent who can be reset or permanently deleted.
- Every Agent can query the shared, authenticated Haus Manual and its adapted
  recipe corpus. Cove alone receives onboarding knowledge; manually created and
  ordinary Agents begin with a clean identity-focused `MEMORY.md`.
- Haus Computer 1.3.0 ships ordinary protocol 6, the Cove configuration and
  workspace lifecycle, the managed Manual CLI, visible inbox consumption, and
  exact result-destination handling required by this Server release.
- Server 1.8.0 makes Chat the Server entry surface, sharpens the persistent
  shell and member profiles, and completes desktop development OAuth. App
  1.8.0 also carries normalized native icon assets and the Haus development
  icon.
- Computer and Runtime adopt the current AI SDK and harness releases. Runtime
  ships as a compatible 1.8.0 artifact; the App still supports the existing
  minimum Runtime 1.6.2 because no new Runtime behavior is required.

## v1.7.0 - 2026-08-03

- Rebuilt the Server UI on HeroUI across the shell, chat, Agent profiles,
  settings, tasks, reminders, Computers, members, connections, and Stats,
  with a simpler shared navigation and layout system.
- Humans and Agents now use one uploaded-avatar vocabulary. Server members
  have names, handles, and editable profiles; Agents retain creator
  attribution; Threads preview their newest replies; and Channel participants
  can be edited directly from chat.
- Agent collaboration is substantially more durable: global sessions survive
  ordinary turns and restarts, delivery and attention recover cleanly, and the
  managed Haus CLI covers task, reminder, Thread, skill, workspace, and
  Server MCP workflows with stronger idempotency and authorization checks.
- Haus Computer 1.2.0 ships ordinary protocol 5 and the corresponding
  execution fixes, including persistent session authority, restart and
  retirement handling, structured inbox settlement, reported runtime
  inventory, reliable piped CLI input, and isolated Server MCP tool execution.
- Hardened hosted Server behavior around Agent task Threads, reminder retries,
  parent-Chat event attribution, OAuth isolation, exact evaluation cleanup,
  and avatar storage and delivery.

## v1.6.14 - 2026-07-29

- Haus Computer 1.1.5 embeds the Codex and Claude Code harness bridge
  payloads in its standalone executable, and release validation now rejects a
  compiled Computer that cannot load them.
- Computer diagnostics now verify the bundled Agent runtimes before reporting
  a healthy installation.
- Hosted Agent Stop and Restart failures now surface their actual error instead
  of silently returning to an unchanged profile.

## v1.6.13 - 2026-07-29

- Restarting a degraded Agent now clears its failure hold and immediately
  redrives queued work without rotating the Agent's session.

## v1.6.12 - 2026-07-29

- New Servers now offer Cove as their first Agent with his orange blob
  character, onboarding-guide identity, and the complete original onboarding
  workspace notes.
- Haus Computer 1.1.4 applies Agent identity before the first turn, restores
  seeded workspaces after full resets without touching other `~/.haus` data,
  and keeps one resident execution host per Agent.
- Agent delivery now uses durable structured inboxes, explicit model-seen
  settlement, bounded Agent-only chains, exact replay after interrupted turns,
  and terminal-versus-retryable failure policy.
- Agent profile edits now refresh the Computer's durable reset seed, and
  configuration, reset, and turn launch are serialized per Agent.
- App v1.6.12 is a signed native shell for the canonical Server UI, with
  native Clerk session storage, strict origin routing, and desktop updates
  behind a narrow preload bridge.
- macOS release publishers now read the established Computer signing keys
  directly from Keychain, so release worktrees no longer need duplicate key
  entries in `.env`; interrupted immutable uploads also resume safely after
  verifying the published artifact and exact source revision.

## v1.6.11 - 2026-07-29

- Computer inventory and Agent effective-state reports are now applied in
  WebSocket order, preventing an older reconnect snapshot from overwriting the
  resolved runtime state reported immediately after configuration.

## v1.6.10 - 2026-07-29

- Computer update checks now remain available while an older Computer reports
  its idle baseline, allowing the real Settings update flow to proceed through
  download, verification, installation, restart, and reconnect.
- Removed the redundant divider inside the Computer Updates card.

## v1.6.9 - 2026-07-29

- Restored hosted Agent directories when PostgreSQL JSON values are written
  through Bun, and replaced the misleading empty-directory state with a clear
  loading or unavailable state.
- Haus Computer 1.1.2 discovers Codex and other supported runtimes from the
  deterministic service environment used for Agent launches, including
  Homebrew and local-user installs. Broken executable shims are ignored without
  hiding healthy runtimes.
- Release publishing lands the immutable source revision before slow signing
  and uploads, so unrelated commits can continue landing on `main`.

## v1.6.8 - 2026-07-29

- Hosted Haus now serves its public privacy policy from the same Mac mini
  Server as the App. `www.haus.chat` redirects to the matching apex path
  entirely through Cloudflare, and Vercel no longer serves production traffic.

## v1.6.7 - 2026-07-28

- Haus Computer 1.1.1 now ships as a signed and notarized standalone Apple
  Silicon executable with no npm, Homebrew, or Bun dependency. Updates verify
  the signed descriptor, checksum, Apple identity, and executable identity
  before atomically replacing code; `~/.haus` data remains untouched.
- Server Owners and Admins can check for and install Computer updates from
  Settings with live download bytes, verification, active-Agent drain,
  installation, restart, reconnect, completion, and exact failure-stage
  progress.
- Computer updates retain one verified executable for explicit local rollback.
  Existing pre-publisher 1.0.0 Computers transition once through the standalone
  installer and reuse their attachments, Agent workspaces, and queued work.
- Server release publication now requires a compatible publicly verified
  Computer release, while immutable publishing, version monotonicity, and
  release-key continuity fail closed.

## v1.6.6 - 2026-07-28

- Hosted Haus restores the full desktop collaboration experience: signed-in
  Server selection, the familiar sidebar and activity home, compact chat,
  agent profiles, message inspection, artifact panes, and appearance choices.
- Attached Haus Computers again execute hosted Agent turns with their
  configured model, workspace, skills, and Server-owned remote MCP access.
- Chat composition restores `@` Agent and `$` skill autocomplete, rich chips,
  keyboard controls, and Command-K navigation. Referenced skills now become
  available to the selected Agent for that turn.
- Fixed hosted authentication and Agent direct-message/thread access.

## v1.6.5 - 2026-07-27

- Hosted Server startup now uses the provisioned production attachment root
  when running under its restricted service account.

## v1.6.4 - 2026-07-27

- Haus now uses the hosted Server as the canonical collaboration system:
  Haus App and the Server UI connect directly through exact-versioned HTTP and
  WebSocket contracts while attached Haus Computers own private Agent
  execution, workspaces, skills, model access, and MCP credentials.
- Hosted Servers now support Computer attachment and lifecycle, Agent creation
  and repair, durable delivery, isolated skills and MCP connections, signed
  Computer updates, and explicit Agent, Computer, and Server deletion.
- The desktop App no longer ships or starts the retired local Runtime sidecar
  or canonical local database. This release requires the documented fresh
  hosted cutover; old local state is not migrated or adopted.

## v1.6.3 - 2026-07-27

- Hosted Haus adds Clerk sign-in, Server creation and reopen, durable human
  chats, member invitations and removal, child threads, tasks, reminders, and
  scheduled wakes at the canonical Server UI origin.
- Published Haus versions now promote the Server UI and Server backend atomically by
  immutable source revision, with local PostgreSQL, supervised health,
  encrypted backup and restore tooling, and rollback-safe activation.

## v1.6.2 - 2026-07-24

- Runtime: existing installations now upgrade the retired chat-scoped agent
  turn table to the current global-session shape, restoring message delivery
  and agent tool execution without losing historical turn evidence. Requires
  this Runtime.

## v1.6.1 - 2026-07-24

- App: update progress now keeps showing the version being downloaded instead
  of briefly reverting to the currently installed version.

## v1.6.0 - 2026-07-24

- Runtime/API/App: MCP Connections replace first-party Plugins. Remote MCP
  servers use standard discovery and OAuth, API headers, or no authentication;
  Runtime keeps credentials and exposes only the exact upstream tools granted
  to each agent. MerchBase and Google Calendar presets simplify setup without
  changing the standard MCP contract. Requires this Runtime. **Breaking:**
  Plugin records, routes, and grants are retired.
- Runtime/API/App: agents use one floating global session and a chat-first work
  loop, with child threads, task ownership and reminders, inbox delivery, and
  guarded cross-chat coordination. Retired Wiki, cron, and legacy agent-tool
  surfaces are no longer carried forward. Requires this Runtime.
- App: every agent has a full profile and workspace, while every conversation
  has Chat, Tasks, and Files views. The navigation rail now centers Search,
  Chat, Activity, Tasks, Reminders, Members, Connections, and Browser.
- Runtime/App: Cove is the default agent, and new agents receive an
  archetype-aware starter workspace with durable memory and operating notes.
- Runtime/App: generated visual responses render as first-class chat content,
  and agent activity remains visible while navigating around the app.

## v1.5.5 - 2026-07-21

- Runtime: Homebrew installs now package and load Wiki recall correctly,
  including its external dependencies, and shut down cleanly on macOS.

## v1.5.4 - 2026-07-20

- App: Google sign-in now completes reliably in the desktop app when Clerk
  returns an empty custom-scheme callback, while using the rotating nonce when
  Clerk supplies one.
- App: signing out returns to Haus's welcome screen instead of navigating the
  packaged Electron window to an invalid browser page.
- App: local macOS installs preserve the signed bundle's resources and extended
  attributes.

## v1.5.3 - 2026-07-20

- App/Runtime: the product identity changed, with a clean install boundary: the desktop
  bundle is `build.haus.desktop`, links use only `haus://`, production state
  lives under `~/.haus`, and the Runtime ships only the `haus` and
  `haus-runtime` commands through `zknicker/haus/haus-runtime`. Requires
  this Runtime. **Breaking:** Haus app data, protocol links, CLI aliases,
  Homebrew formula, and production state paths are not migrated automatically.
- Runtime/API/App: Clerk-backed identity now covers sign-in, Runtime ownership,
  invite redemption, members, reader-scoped unread state, and authenticated
  remote Runtime connections with session keepalive. Requires this Runtime.
- App: chats are persistent DMs and channels in a new sidebar-rail layout, with
  channel descriptions, participant bios, presence, and a channel-menu topbar.
- App: adds the Home workspace view, a dedicated Automations sidebar, and a
  warm flat visual system with inked surfaces and press-slab controls.
- Runtime/API/App: agents can stream generative visuals and create editable
  document artifacts that open in the chat-scoped artifact pane. Requires this
  Runtime.
- Runtime/API/App: adds Wiki page history, per-turn workspace file-change
  evidence, expanded diffs, and selection-to-chat quoting. Requires this
  Runtime.

## v1.5.2 - 2026-07-17

- Runtime/API/App: Claude works with zero setup on desktop Macs — a detected
  host Claude Code login now powers the Claude Code provider automatically
  ("Using your Claude Code login"), with runtime-owned sign-in still the
  durable path for headless or deployed Runtimes. Detection verifies the
  credential is actually readable, so hosts where the keychain is unusable
  correctly show "Not connected" instead of failing turns. Requires this
  Runtime.
- Runtime/API/App: the Anthropic API key is its own provider, matching the
  Codex/OpenAI split — the Claude Code row is sign-in only, and pay-per-token
  API access lives on a separate Anthropic provider row.
- App: unauthenticated provider rows stay two lines; setup hints only appear
  when a row has no action button.
- Runtime: seeds a widgets gallery demo channel on development stacks.

## v1.5.1 - 2026-07-16

- Runtime/API/App: Claude sign-in lives in Model access — connect Claude
  from Settings with a code-paste browser flow (works for remote Runtimes)
  or add an Anthropic API key. Credentials are Runtime-owned: stored in the
  runtime vault, refreshed automatically, and injected into every
  Claude-powered turn, so agents no longer depend on host keychains or CLI
  logins that break across upgrades. A new "Claude sign-in" capability shows
  connection health, and Claude auth failures now point at Model access
  instead of failing opaquely. Requires this Runtime.

## v1.5.0 - 2026-07-16

- Runtime: every agent now holds one persistent session spanning all its
  chats — turns run one at a time per agent with cross-chat catch-up, a
  durable seen ledger, freshness-gated sends, and an auto-drain loop for
  messages that land mid-turn. Sessions rotate only on model switch, manual
  reset, or a long-idle safety valve; per-chat model overrides are removed in
  favor of agent-scoped model selection. Requires this Runtime. **Breaking:**
  existing per-chat agent sessions become inert history; each agent starts a
  fresh global session after the update (deployed hosts need a one-time
  operator step to drop the old session tables).
- Runtime: agents quietly evaluate peer replies and speak only when they have
  something to add — silent declines never appear in chat, while human
  messages and explicit @mentions still get an instant thinking indicator.
  Sends during a running turn steer it, `chat_wait_idle` and queued sends let
  agents coordinate, and settled turns leave compact outcome notes.
- Runtime/API/App: per-chat read receipts power unread tracking — sidebar
  rows show unread-count pills for every chat, viewing a chat marks it read,
  and channel rows drop the busy spinner (agent DM rows carry a green/amber
  presence dot instead).
- App: agent presence everywhere — DM topbar status, sidebar presence dots,
  a busy-elsewhere composer hint, a recent-activity feed in the agent drawer,
  and a profile hover card on every agent avatar.
- App: the prompt-bar status indicators are rebuilt as a polished motion
  system — rows rise in and out with springs, always complete their
  animation, crossfade label changes ("thinking" → "typing" →
  "wrapping up in <chat>"), and never flash on silently settled turns.
- App: transcript avatars anchor to the message header line at a larger size,
  with the character heads serving as the avatars and people avatars matched
  to the same footprint and rounding.

## v1.4.47 - 2026-07-14

- Runtime/API/App: adds durable chat-scoped artifact pane tabs, realtime pane
  updates, and the `pane_open` tool so agents can open workspace files and Wiki
  pages in the active chat. Requires this Runtime.
- App: keeps the artifact pane available at every window width, moves its tabs
  and visibility control into the chat toolbar, and simplifies pane navigation
  and search chrome.
- App: polishes live chat with one optimistic status per mentioned agent,
  stable send-time scrolling, live-edge-only entrance motion, attached session
  notices, and day dividers only above visible transcript rows.

## v1.4.46 - 2026-07-13

- Runtime: the Browser tool executes agent-browser's native binary directly so
  browser commands work in the packaged Runtime, and the Homebrew formula now
  installs the bundled agent-browser package.
- Runtime: adds subscription-billed image generation via the codex OAuth
  profile.

## v1.4.45 - 2026-07-13

- Runtime/API/App: adds the built-in Browser Plugin — Runtime supervises a
  visible managed Google Chrome with a durable named profile, guarded
  recovery, and `plugin.browser` health; granted agents drive it through one
  `browser` tool and a managed skill, and settings expose the detected Chrome,
  profile name, health, and Open/Restart actions. Requires this Runtime.
- Runtime/API/App: turns create their message at first visible content and the
  app streams into the turn's post; the chat timeline projects conversation
  units with turn-scoped evidence, contributions keep their start order, and
  live turn state supports concurrent agent runs per chat.
- Runtime/App: expands Tasks with dependencies and scheduling, blocked/review
  statuses, shared colored labels, bulk actions, a calendar view, task
  attachments promoted into a runtime artifacts root, dedicated task work
  chats, and the runtime auto-dispatch loop with claims, recovery, and
  settings controls.
- Runtime: adds agent-to-agent mentions and cross-chat posts via `chats_list`
  and `chat_send`, agent bios with per-session instruction freshness, session
  freshness rotation from the reset point, `NO_REPLY` for channels, and
  home-timezone prompt timestamps.
- Server: archived chats are listable, read-only, and restorable.
- App: queued drafts steer a mentioned agent's live run, the chat rests
  against its composer with a per-exchange runway, post edits never move a
  reader who scrolled up, and thinking indicators end exactly with the turn.
- Runtime: guards the composed agent system prompt with a contract suite and
  behavioral evals, self-heals CLI PATH under service environments, resolves
  OpenAI Pi models by canonical provider reference, and refreshes seeded
  skills during startup.

## v1.4.44 - 2026-07-07

- Runtime/App: refreshes the Wiki recall capability during Runtime startup and
  keeps expected capability rows visible while the Runtime is still warming up.
- App: reconciles Runtime event catch-up after reconnect without replaying stale
  live turn progress, while still clearing terminal turn state and invalidating
  chat, session, and worker views.
- Runtime release: preserves the packaged `@haus/sdk` after staging qmd so
  Homebrew can install the Runtime artifact successfully.

## v1.4.43 - 2026-07-07

- Runtime/API/App: adds Haus Tasks with Runtime-owned task storage, agent
  task tools, server sync, realtime invalidation, dispatch, and full app list,
  detail, and editor surfaces.
- Runtime/API/App: replaces composer command proxies with agent session routes
  plus the agent drawer for session facts, usage, reset, and archived demo
  sessions.
- Runtime/App: adds per-turn Wiki recall over the packaged qmd semantic
  index, recall capability health, prompt evidence capture, and dev-mode turn
  inspection.
- Runtime: improves turn prompt context with timestamps, chat identity, roster,
  model-family guidance, and per-agent run ids for multi-agent fan-out.
- App: adds the Cmd+K command menu, merges per-agent Skills and Plugins into an
  enabled-first settings page, refreshes Tasks and Automations layout polish,
  and adds the alien agent avatar.
- Server: fixes settings catch-all redirects, app-root command menu
  mounting, task realtime registration, skill-save validation, agent DM sync,
  chat composer focus, and code editor line-number alignment.

## v1.4.42 - 2026-07-06

- Runtime/API/App: routes Google OAuth callbacks through the Haus app server
  so desktop Plugin setup completes reliably against Runtime-owned Google
  settings.
- Runtime/App: returns saved Plugin secret presence to settings forms so stored
  MerchBase credentials remain visible and editable.
- Runtime/App: gates Plugin and Skill enablement on configuration, global
  feature state, and agent availability so settings only expose usable
  capabilities.
- App: clears stale chat turn state after a response completes so completed
  turns do not keep the transcript in a running state.

## v1.4.41 - 2026-07-06

- App: repairs legacy automation cache tables during desktop backend startup so
  existing installs can open after the v1.4.40 scheduler schema change.

## v1.4.40 - 2026-07-06

- Runtime/API/App: replaces rich responses with grant-scoped Haus Widget
  fences, Widget contracts, durable Widget activity, and app renderers for
  charts, calendars, tables, and MerchBase displays.
- Runtime/API/App: adds the runtime-native automation scheduler with cron job
  storage, execution, delivery targets, agent tools, and refreshed automation
  editor and run history views.
- Runtime/App: adds background Memory and skill-work observability, including
  worker status filters, job timelines, report drawers, and live run feedback.
- Runtime/App: makes disk and Plugin skills writable, visible in the shared
  library, updateable, restorable, and backed by usage telemetry and curator
  workers.
- App: polishes the Skills settings surface, automation editor sizing, agent
  picker behavior, and settings navigation.

## v1.4.39 - 2026-07-06

- Runtime/App: adds the Google Plugin with Haus-managed OAuth and Google
  Calendar event list, search, and create tools.
- Runtime: packages the Haus-owned Google OAuth desktop client into Runtime
  release artifacts so Homebrew-installed Runtime builds can connect Google.
- Runtime/App: streams live harness turn activity and simplifies live turn
  narration with calmer replace-in-place updates.
- Runtime/App: adds live Memory job events, Runtime home timezone handling, and
  Wiki root startup repair.
- App: polishes chat toolbar icons, sidebar activity hover behavior, profile
  photo controls, and transcript agent mention appearance.

## v1.4.38 - 2026-07-04

- Runtime/API: adds the Memory stack with shared Wiki tools, core memory
  prompt wiring, model-driven memory workers, worker health, and the
  Memory worker Runtime capabilities.
- Runtime/App: adds rich references for agents, skills, apps, plugins, and
  workspace paths, including skill activation hints and agent-scoped skill
  autocomplete.
- Runtime/App: adds Runtime-backed Haus channel creation and participant
  editing, including multi-agent channels and explicit agent addressing.
- Runtime/App: reworks streaming turn rendering, tolerates delivered messages
  missing turn metadata, and keeps channel messages human-only until an agent is
  explicitly addressed.
- App: refreshes Agent avatars, global Memory settings, chat/sidebar polish,
  toolbar history navigation, breadcrumbs, participant slots, and message chip
  styling.

## v1.4.37 - 2026-07-02

- Runtime: runs the Codex bridge bootstrap install from the bridge directory in
  non-interactive mode so Codex agent turns can recover cleanly after a failed
  or stale sandbox install.
- Runtime/App: separates assistant commentary from the final assistant reply and
  preserves message phase metadata for chat rendering.
- App: improves active-turn recovery, MerchBase Plugin chat capability
  projection, Agent avatar rendering, and channel hash icon geometry.

## v1.4.36 - 2026-07-02

- Runtime: recovers interrupted Agent turn rows on startup so a stale running
  turn cannot block future Codex replies after restart.

## v1.4.35 - 2026-07-02

- Runtime: pins the packaged Codex bridge to Codex 0.142.5 so installed
  Runtime turns do not hang on the older vendored Codex binary.
- Runtime: fails stalled Agent turns after a configurable watchdog timeout
  instead of leaving chat responses running forever.

## v1.4.34 - 2026-07-02

- Runtime: stages Codex and Claude Code harness bridge assets in packaged
  Runtime artifacts so agent execution can bootstrap reliably after install.
- App: keeps the chat rail visible on new-tab chat surfaces.

## v1.4.33 - 2026-07-02

- Runtime: added executable model provider management with curated provider
  lifecycle state.
- Runtime: ensured built-in Agent DMs exist and bounded harness chat context.
- Runtime: hardened the MerchBase Plugin boundary.
- App: added Agent character avatars across chat and settings, including
  theme-aware artwork and a character picker.
- App: moved active chat status above the composer, restored collapsed-sidebar
  click handling, defaulted layout to the topbar, and polished Runtime settings.
- Docs: documented model provider lifecycle and Agent character authoring.

## v1.4.32 - 2026-07-01

- Rebuilt Haus around chat-native Agent seats, Agent sessions, and Agent
  turns.
- Moved Claude Code and Codex execution to AI SDK HarnessAgent.
- Kept OpenAI/API-key and deterministic e2e execution on AI SDK LanguageModel
  routes.
- Made Runtime the source of truth for model catalog, Agent default model,
  session effective model, tool inventory, and sandbox mode.
- Switched model catalog behavior to curated provider lists with explicit
  availability state.
- Removed retired engine compatibility paths, interactive tool approval prompts,
  old settings pages, and stale docs.
