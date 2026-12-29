---
summary: Choices the code makes on purpose but cannot explain, grouped by area. Each one looks like something to fix until you know the reason.
read_when:
  - about to change, simplify, or "fix" behavior that looks odd, missing, or inconsistent
  - adding a capability Haus seems to lack (threads, private Drive folders, a search key, reactions to PR comments)
  - touching Agent delivery, sessions, repos, MCP, realtime, Postgres access, or the iPhone transcript and keyboard
---

# Decisions

Only choices that are live in the code and that someone would plausibly undo without the reason.
Delete an entry when the code stops doing it. Ideas, history and plans do not belong here.

## Messages and places

- **Every Chat row is written by a human or an Agent and is visible to every reader.** Facts only an
  Agent should see go in `agent_inbox`. Never add a hidden or Server-authored message.
- **Every Message carries readable `content`,** whatever its `body_kind`, so older clients and unknown
  kinds degrade to text. There are no per-kind payload versions.
- **No Threads.** With several homes for work, Agents needed placement rules and still put results in
  the wrong place. Channels, DMs, Captain chats and Tasks are the only places.
- **A message between Captains lands in the receiver's own chat.** It wakes that Captain, and the
  answer lands in the sender's chat, as between Claude Code sessions. A shared chat per pair would be
  one more place for work to get lost. People can open both chats and see a link in each, but nobody
  is notified: the sender passes on what matters. Work for another Captain is still an Issue.
- **A channel belongs to no Project, and members are its only rule.** When each Project had one,
  Captains of two Projects had nowhere to talk. People and Captains start channels the same way.
- **Nothing expires a channel.** Archiving hides it and the next message brings it back, so an early
  archive costs nothing.
- **People and Captains post only where they are members, and mentioning an outsider is refused.**
  Anyone can read any channel. Outsiders who could be mentioned dropped out of hearing, and
  follow-ups reached the wrong Captain. Tasks keep the same rule for Captains outside their Project.
- **The Server records which message a post is for.** A person waits where they asked and never sees
  an answer left in a channel or on an Issue. Captains passed `--from` on fewer than half their
  Tasks, so a turn links its own posts to the message that started it, through every follow-up. A turn
  started from two chats or by two people links nothing without `--from`.
- **Only `--done` ends the wait.** The newest answer names the message still waiting until the asker
  replies there with `--done`. Ending it at the asker's next post ended it on progress notes.
- **A new Server starts with no channel, Project or Agent.** There is no setup gate: it would pick a
  model, Device and role before the Owner has any.
- **A removed member keeps a revoked membership row,** so authorship and DM history stay intact.
  Rejoining bumps the stint and hides the old DM from them.
- **What needs a person is an explicit Decision.** Inferring it from unanswered messages kept chatty
  Agents' rows up. Decisions have no skip, remind, undo or edit.
- **A stale view refuses a Decision** instead of holding a draft: an unseen message may already have
  settled it.

## Agents and sessions

- **A Captain keeps one session across every chat, with no rotation.** Recycling on a cold wake meant
  a hand-built briefing that competed with engine compaction.
- **There are no per-chat trust domains.** An Agent may use what it learns anywhere. Hard isolation
  means a separate Agent.
- **A Task is a hidden `agents` row of kind `task`.** Every people list, roster, routing or access
  query over `agents` must filter to captains.
- **A turn a person steers never wakes the Task's Captain.** People work with a Task directly, and a
  Captain woken on every turn spent its session on work it was not running. It hears the turns it
  asked for, a merge and an archive. An @mention in a Task brings it that one message.
- **What a Claude Task writes mid-turn is posted at once but counts only when the turn ends.** Five
  progress lines were five unread and five pushes for one piece of work. The last text of the turn
  counts and notifies once; a mention still does so straight away. A turn a deploy or crash cut stays
  uncounted until the turn that continues it ends, or is stopped.
- **A failed turn tells the person steering it only once Haus stops retrying.** Most failures recover
  on the next try.
- **Archiving a Task never uses the runner's retire,** which bars the agent id for the runner's
  lifetime and would break unarchive.
- **A person merges a pull request from Haus; no Agent has a merge tool.** The press merges only the
  head commit they were shown. GitHub's own rules decide whether it may, and it shows there as the
  Haus bot.
- **Whoever may message a Task may stop its dev servers,** since they could ask its agent to. Only the
  person who attached a Mac may open a page on it.
- **Text outside `haus message send` reaches nobody, except from a Task on Claude Code, Codex or
  Antigravity.**
  Silence is the default for a Captain. New product actions are CLI verbs, not engine tools.
- **Claude runs on Claude Code, ChatGPT models on Codex and Gemini on Google's Antigravity CLI.** A model
  from any other provider has no engine, so Haus fails the turn instead of picking one.
- **A Task keeps its vendor's own prompt, and Haus posts the text it writes.** The models are tuned for
  those harnesses, so Haus appends only facts they cannot know. Its text skips the freshness hold and
  the rule on naming Captains from other Projects, because nobody would tell it to rewrite.
- **A Captain has the Haus prompt alone, in place of Codex's.** Codex's own tells the model that people
  read what it writes, and a Captain's text reaches nobody.
- **Codex runs with no environment, so its own shell and file tools have nowhere to act.** They would
  run on the runner, not the person's Computer. `codex-isolation.test.ts` fails if an upgrade offers
  its model a new tool.
- **GPT models on Codex call Haus tools directly, not from scripts.** Codex runs its GPT-6 models in a
  mode where the model writes a script and sees only what it prints: output past 10,000 tokens lost its
  middle, a failed step let the next one run, and a command longer than the script's wait was cancelled
  when the turn ended. Coding evals tied. Haus also drops the three sentences of Codex's prompt that
  teach scripting, and `codex-catalog.test.ts` fails if an upgrade rewords them.
- **Codex signs in with tokens the runner hands it over stdio.** Its credential store is memory only,
  so no token reaches an Agent's folder.
- **Codex reaches Haus tools over MCP on the runner's loopback, with a secret per process.** Its dynamic
  tools are fixed when a session starts, and a Captain's session outlives many releases. The secret
  stays in the process's environment, so nothing else on the host can call the tools.
- **Codex gets the rules and memory as additional context, whole, on every turn.** It keeps every user
  message through a compaction, so copies sent in the turn's text pile up. Of additional context it
  keeps only the current set. People's messages survive a compaction word for word, up to 64,000
  tokens of them. A part that stops being sent stays in force, so each set ends with a part that says so.
- **A GPT session belongs to the account that made it.** Another account cannot open its sealed
  reasoning, so Haus fails that Captain's turn as a sign-in problem and keeps the session instead of
  starting over. The account it tried works, so its connection stays healthy.
- **Google's CLI keeps its own login, and Haus never reads it.** Google's terms allow running its
  unmodified CLI but not using its tokens in other software. So the login stays on the runner's disk,
  and the Server stores only which folder holds it. A runner deletes a folder only when the Server
  sends the whole list of logins still in use.
- **Each launch links the Agent's profile to that login again.** When the CLI refreshes a login it
  replaces the link with its own copy, which would go on working after a new sign-in or a disconnect.
  So a disconnect ends the processes on that login before it deletes it. A new sign-in lets their
  turns finish first.
- **Google's sign-in runs with nothing on its PATH.** The CLI opens Google's page itself, on whichever
  machine the runner is, and on macOS it ignores `BROWSER`.
- **Haus tells a GPT session once when its tools changed.** Codex swaps the tool list without a word in
  the conversation, and some Captains kept to their old calls until the next compaction. Codex's own
  notice (`incremental_tools`) needs its lite request format, which turns off parallel tool calls.
- **Token counts for GPT leave out what a compaction used.** Codex reports it only for a session it
  has just created, not for one it resumed.
- **Antigravity asks before each Haus tool, and Haus answers in the runner.** Its flag to skip the asking
  would also approve any tool an upgrade adds. Refusing a call ends the turn without a word, so Haus
  fails that turn. Three of its own tools (`list_resources`, `read_resource`, `manage_task`) cannot be
  turned off, and `antigravity-isolation.test.ts` shows they reach nothing.
- **Antigravity runs with an empty `PATH`.** Its sign-in runs the first `open` it finds there, whatever
  `BROWSER` says, and would put a page on the screen of whoever sits at the runner.
- **An Agent's Antigravity folder is named `work` so that it sorts after `subagents`.** One process reads
  the agent file of every folder open in it, and the first path in the alphabet wins, so a subagent
  would otherwise get its parent's prompt. All of an Agent's subagents share one folder, because each
  new one changes the parent's prompt and loses its cache.
- **The Haus prompt goes to Antigravity with each open, not in its agent file.** A resumed session keeps
  the agent file it began with, so a changed prompt would never arrive.
- **A message with a word like `/plan` in it goes to Gemini as an attached text.** Antigravity replaces
  such words with instructions of its own anywhere in a message, and no setting stops it.
- **A message sent to Gemini during a command goes at once, not when the command ends.** Antigravity
  takes a message in only at its next step, so one sent as the command ends arrives a step late.
- **Haus reads a Gemini compaction from the context size.** Antigravity compacts without saying so, and
  the only trace is a size that falls by half or more from near the limit Haus set.
- **Haus reads what a Gemini compaction kept from Antigravity's own records.** The summary holds what people
  wrote, then the model's notes on its work. How much fits is Google's to change from afar: with a Google
  login, all messages of a session shared 81,920 bytes, while a stand-in without Google shares 10,240
  among the last ten. The whole summary is then cut from its end at 0.45 characters per token of the
  compaction limit. Once Haus guessed at this and sent back messages that were still there. At a test
  limit of 80,000 tokens those copies pushed the notes out, and Gemini began its reading again after every
  compaction. At the real 256,000 both fit. The session's database has the summary as it was sent, once the
  next step has run. The transcript cuts it at about 49,000 characters, so only an idle compaction, which
  no step follows, is read from there. After one, a message in the missing part comes back once too often.
  A message sent while Gemini compacts stands after the summary or arrives a step later, so it is not cut.
- **Haus gives Gemini back only what a compaction cut.** Cut messages come back with the next tool call or
  at the start of the next turn, because Antigravity compacts without a word and takes nothing in before
  its next step. A turn that ends with its own message cut goes on, once, because Gemini has stopped
  halfway for want of the instructions at its end. When the notes were cut, Gemini gets Haus's record of
  what the turn read, ran and wrote. When they were kept it gets none, because it goes on from them.
- **Haus never sends Gemini a long tool result as a message.** Antigravity cuts a tool result but not a
  message below 192,000 bytes, so other clients do this. Each such message would stay in the space the summary shares among
  everything people wrote, and a few would cut the people's own words.
- **Haus sends Gemini one message at a time and sends a refused one again.** Antigravity refuses a message
  while it waits for a permission. Haus answers those itself, but a message already on its way can
  cross the request, and the refusal can arrive before the request does.
- **Haus posts Gemini's text only once the next thing shows it held.** When Google's stream breaks,
  Antigravity asks again without a word, and the broken text looks like any other. A tool call, a
  steered message or the end of the turn proves a text; another text straight after it replaces it.
  Two cases look the same as a finished answer and are posted: a stream that closes early without an
  error, and one that breaks while a steered message waits.
- **Haus cuts the middle out of a tool result over 10,000 bytes for Gemini.** Antigravity would do it
  anyway, with no setting against it, and send Gemini to a file its tools cannot open.
- **Antigravity runs one Haus tool at a time.** The setting that allows several also lets Gemini write
  to the chat while it waits for them.
- **Unsettled deliveries replay at least once.** A duplicate effect is better than a dropped human
  message.
- **The runner posts the composed-drain receipt before the model streams.** Otherwise the send
  freshness gate treats the drained message as unseen and holds the first reply.
- **Unsent drafts live on the Server,** which is the record of what the Agent had seen.
- **A deploy drains the runner, and a turn it has to cut continues on the same session.** A command
  that was open ends `unknown` and never runs again. Agents answer nothing until the new runner is up.
- **Agent read positions need no settle window.** `chats.last_message_sequence` is allocated under the
  Chat row lock, so nobody sees N+1 before N.
- **Typing ends only on a `--done` send or turn end,** and is not filtered by judged relevance. Ending
  it on any send cleared it on "looking into it" while the work went on.
- **Routing errors are asymmetric.** Wrongly excluding an addressed Agent silently drops work. Change a
  routing question, model or threshold only with zero wrong exclusions in
  `scripts/mention-scope-eval.ts`.
- **No scheduled heartbeats or nightly dreams.** They cost turns for little value, and dream diffs
  leaked what Agents learned in DMs. The memory tidy posts nothing for the same reason.
- **A new Agent introduces itself once, in its own Captain chat.** When it greeted `#all` and its
  creator introduced it too, one creation cost 19 extra turns.

## Runner and models

- **Haus delivers rule files itself.** No runtime may load `AGENTS.md` or `CLAUDE.md` from the
  workspace, its ancestors or the operator's home (`settingSources: []`).
- **Claude launches pass `snapshot: false`.** Claude Code otherwise resends the first system prompt on
  every resume and ignores updated instructions.
- **Haus runs idle compaction itself,** because Claude Code's never arms for the SDK entrypoint.
- **Claude gets PDFs as text and page images.** A PDF returned from an MCP tool is saved to disk and
  the model sees only a filename.
- **Web search uses the model connection's own provider.** There is no separate search key.
- **A runtime that cannot steer mid-turn needs its own prompt variant** before it joins the harness
  map, because the system prompt promises mid-turn notices.
- **Provider citation markers are stripped, not mapped to URLs.** Their ids cannot be resolved
  reliably, and a wrong link is worse than none. Citations are Markdown links in the body.
- **Never read runtime transcripts for usage.** A 30-day scan read gigabytes and exhausted memory.
- **Thoughts are volatile and never stored,** because raw reasoning can quote anything the Agent read.
  Only web-search results feed their phrasing; shell and fetch output leaked local content.
- **Images use the Server Owner's own provider keys,** never the deployment's. There is no
  draft-then-finalize or upscale, because a higher quality setting renders a different picture.

## Computers and repos

- **None of these is a sandbox:** the per-Agent `HOME`, browser tab labels,
  Computer Secrets, or the Computer use switch. An Agent runs as the machine's user. Never present or
  rely on them as isolation.
- **So only the person who attached a Computer can widen its access or turn on Computer use.** Admins
  can only narrow it.
- **Machine tools take a `computer` target per call.** One session spans every chat, so a sticky
  "current machine" would leak between them.
- **A tool call with an unknown outcome is never rerun.** Shell commands are not idempotent.
- **Install, update and rollback never touch `~/.haus`,** which holds identity, queues and workspaces.
- **Haus never launches, restarts or closes Chrome.** Someone else owns the browser.
- **Each site restriction applies to every Agent on the Server.** A redirect, popup or embedded
  request can visit a site without naming it in a tool call. On Computers that must block sites,
  use an isolated Chrome context with its own network filter so the person's tabs are unaffected.
  Keep the assigned id when a Computer goes away so a missing device never lifts the restriction.
- **Workspaces are plain directories with no disk cap.** Low disk is a warning, never a gate.
- **Agent checkouts are git worktrees that share the person's `.git`.** The tampering risk was
  accepted; do not go back to clones. Changing the Repos folder never moves clones, because worktrees
  point into them.
- **Cleanup never removes uncommitted or unpushed work.**
- **Haus runs only the setup a repo already declares** (`conductor.json`, Codex's
  `environment.toml`). It has no format of its own and never guesses from `package.json`, because a
  wrong guess runs something.
- **Haus has no run command.** The agent starts a project like any other command, and Haus lists the
  web pages that answer. A run button needed config formats, reserved ports and run records, and
  still missed whatever the agent started itself.
- **A dev server belongs to the Task whose agent started it, never to a port number.** Every command
  carries `HAUS_STARTED_BY`, and Haus follows parent processes until it finds one. macOS hides the
  environment of its own programs, so the Task's known background commands count too. When neither
  names a Task, the server is left out rather than guessed, and Haus never stops it.
- **A dev server page opened from afar has the viewer's size and pixels.** Chrome streams the pixels
  of its Mac's display, so the Computer enlarges the tab's view to stay sharp on a 1x Mac. A frame
  stops at 4.5 megapixels, because colorful noise past that breaks the 4,000,000-character frame
  limit; a larger window keeps its layout and loses some sharpness.
- **A Task whose starting repo does not open does no work.** An agent told only that a checkout failed
  went on in an empty folder. The run fails, the Task pauses, and a person can retry or start it
  without the repo. A worktree that is already there still opens when its fetch fails, and a failed
  setup script stops nothing.
- **A Task's checkouts stay listed while its Computer is offline; its dev servers do not.** A branch
  cannot move on a Mac that is off, and a page there cannot be opened. The Server keeps the list in
  memory, so after its restart a Task shows the repo it started on until the Computer reports again.
- **A Task's tool calls start in the worktree of the repo it started in,** as they do in Claude Code,
  Codex and Conductor. Checking out another repo never moves them, so a relative path keeps its
  meaning. Attachments and images `haus`
  saves go to the Agent's home by default, or they would dirty the repo.
- **Repos belong to the Server, not a Project,** because work crosses Projects.
- **Clones and pushes use the Haus GitHub App, never the machine's login.** That login would let any
  member reach any private repo the person can.
- **Agents change only listed repos on GitHub, through git or GitHub's own tools.** The App is often
  installed on a whole account, so a tool that changes a repo gets a token for that one repo. Reads
  are not limited, because Agents look things up in public repos. A GitHub tool whose name does not
  mark it as a read counts as a change.

## Connections and Triggers

- **Integrations are MCP connections the Server brokers.** Credentials never reach a prompt, tool
  argument, audit record or Computer.
- **Upstream MCP failures return 424, never 5xx.** The production edge replaces 5xx bodies with HTML
  and loses the typed error.
- **Only catalog presets can use a hosted connector's private transport.** A custom URL must never
  select a connector process.
- **CoinGecko uses SSE** because the HTTP client loses its session when CoinGecko rejects the optional
  inbound stream.
- **No GitHub Actions secret tools.** The value would be written into execution journals.
- **No GitHub Notifications.** That API refuses GitHub App tokens.
- **No PR or issue comment Triggers.** An Agent that replies through MCP writes as its human and would
  wake itself.
- **GitHub Triggers have no self-event filter,** because a payload cannot identify an Agent. The chain
  budget bounds loops.
- **Delivery recovery ignores GitHub's `status=failure` filter,** which misses timeouts and connection
  errors.
- **Binding a GitHub installation needs a Haus Owner or Admin who also owns the GitHub account.**
  Seeing an installation is not authority.
- **The Server never interprets a webhook payload or a reminder script.** It bounds, stores and
  relays them. Only the Agent's machine runs a script.
- **`message_causes` has no foreign key** and snapshots the title, so a cause outlives its deleted
  Reminder or Trigger.
- **The Server never guesses a reminder's timezone** from the requester, since the message is often
  someone else's. `sender_tz` stays on message headers because Agents skip the lookup and answer in
  UTC.

## Storage and access

- **Queries and transactions use separate Postgres pools.** Bun can hand a transaction's connection to
  a plain query, which strands the Server row lock and wedges writes.
- **Keep prepared statements on.** Turning them off changes how JSON parameters are encoded.
- **No row-level security.** Services and `server_id` constraints enforce tenancy.
- **Drive pulls at turn start and pushes after the reply.** Mounts, continuous sync and git backing
  were each a second history. Drive has no private folders: everyone can read every Agent's memory.
- **The private R2 bucket has no CORS policy,** so the App previews text through `artifact.text`.
- **Public `/f/` links serve HTML as plain text and have no preview page.** User content must not run
  on the App's origin. PDFs omit the CSP because browser viewers refuse to render under it.
- **`GET /api/avatars/:id` is unauthenticated,** because an `<img>` cannot send a token. Ids are
  opaque and each upload mints a new one. The table allows 2 MiB, above the 512 KiB upload cap,
  because an older avatar is that large.
- **Execution evidence is pushed by the executor and read from the Server,** never fetched from a
  person's machine. Task readers can see a Task's steps; Captain journals stay with Owners and Admins.
- **Telemetry carries allowlisted identifiers only,** never prompts, arguments, URLs or raw errors.

## App and realtime

- **One tRPC client per WebSocket.** Request ids are per client, so a second client silently replaces
  a live subscription.
- **Events carry ids and each read owns its state.** One union stream with replay froze every chat
  when a single subscription failed.
- **After a stream starts, a read is repeated only if the Server says it changed.** Each answer
  carries the Server's mark and `server.changes` compares it. A stream that skips
  `noteRealtimeStream` is read again every time.
- **`repo.list` never asks GitHub or a Mac.** One slow Mac held the whole page for five seconds.
  `repo.access` and `computer.repoFolderStates` ask separately.
- **Anything that can revoke membership must also publish `server.updated`.** Streams recheck
  membership only when their own topic delivers.
- **The Server shell stays mounted through token refresh and reconnects.** Only a change of person is a
  React key.
- **The five kept chat views stay alive while hidden.** Code that relied on remounting must gate on
  `usePanePresence` or `useViewShown`. A component that builds DOM from props must rebuild from the latest ones.
- **Page code never sits behind `React.lazy`.** It suspends even when loaded, and React then holds the
  blank fallback for about 300 ms. Use `loadedModule`.
- **Never set `refetchOnMount: false`** on a query that navigation unmounts. Events that marked it
  stale would never be fetched.
- **The transcript window is not TanStack Virtual.** Absolute positioning breaks prepend, restore and
  visibility tracking.
- **Turn journals bypass React Query.** They are neither canonical state nor cache.
- **Source pills show no favicons,** which would send every visited host to an icon service.
- **Visuals have no charting library.** Chart.js brought its own styling and blocked streaming. The old
  widget activity rows are replay only.
- **A new sandbox resource needs** an exact version and path, CSP pin tests on web and iPhone, and a
  visuals skill update.

## iPhone

- **The transcript is a flipped `UITableView`.** SwiftUI scroll positioning failed three times on
  device.
- **The keyboard is read through `KeyboardInset`,** not SwiftUI's safe area, which floated the
  composer, went stale after a pop and lagged a drag. It rides the keyboard's own curve frame by
  frame, because a SwiftUI animation starts late enough for the keyboard to cover the composer. The
  curve comes from the guide's own animation: a keyboard notification's duration is wrong after a
  drag. Read the guide of the outermost view under the window: on the open Duo every guide inside a
  split reports no keyboard. It also trusts the last keyboard notification, for a screen mounted
  while the keyboard is up.
- **Never feed the composer's measured height back through state.** The transcript sees it a layout
  pass early.
- **Transcript cells are `UIHostingConfiguration`.** They inherit no custom environment and keep their
  first height, so pass closures and report later size changes through `rowRevision`.
- **The 200-message window is deliberate.** The web keeps loaded pages; the phone bounds memory.
- **Realtime recovery is a hand-written copy of the web's rules.** Change both.
- **Layout follows size class and where the system puts its bars,** never orientation or screen size.
- **Tab bar visibility goes on tab content.** A pushed screen's never reaches Duo's rail.
- **The list rail is Haus content outside the split,** because a system column stops near 280 pt. Its
  handle takes the touch at zero distance, or the system drag steals it.
- **Tab stacks rebuild when the bars change,** or folding leaves a hidden navigation bar with no Back.
- **Do not use `toolbar(removing: .title)` on the Task screen.** It crashed on iOS 27.2.
- **Voice audio callbacks stay `@Sendable`.** Otherwise Swift assumes the main actor and traps on the
  audio thread.
