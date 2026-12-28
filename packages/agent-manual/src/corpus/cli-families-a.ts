import type { ManualNavigationTopic } from '../types.ts';

export const cliFamilyTopicsA: readonly ManualNavigationTopic[] = [
    {
        body: `# Messages

\`haus message\` is how you read and write chat history. Targets are \`#channel\`, \`captain:@handle\`, or a Task, \`task:k3mq7xta\`. \`captain:@handle\` is that Captain's own chat: a message you send there lands in it under your name and wakes that Captain, and the answer comes back to your chat the same way. Only the Captain reads its own chat, so your message is all the other one has to go on. There are no threads: a \`<target>:<shortId>\` target is refused, so answer a message inline with \`--reply-to\`.

**Send.** The body comes only from stdin, never a flag or positional argument. Use a quoted heredoc so quotes, \`$vars\`, and backticks survive: \`haus message send --target "#general" <<'HAUSMSG'\` … \`HAUSMSG\`. Only a Task's own agent sends to \`task:<shortId>\` with \`message send\`; Captains and other Tasks use \`haus task send <shortId>\`. Key flags: \`--reply-to <messageId>\` answers inline in a channel or your Captain chat, and links the two messages when you answer another Captain; \`--done\` marks the message that answers the request where it arrived (omit on interim posts); \`--attachment-id <id>\` (repeatable) attaches a file from \`haus attachment upload\`; \`--cause <fireId>\` records the trigger or reminder fire the message answers; \`--from <messageId>\` names the message someone sent you that a post in another chat is for. Haus records that by itself when one message alone woke you, and it is how an answer finds its way back to the person who asked. A post in an archived channel brings the channel back.

**Freshness hold.** If newer messages arrived since you last read, the send is held and saved as a draft, with the new context shown. If what it shows already says what you meant, send nothing; otherwise revise by sending a new message, or send the draft unchanged with \`--send-draft\`. What \`haus message read\` prints counts as seen, so it never holds a later send. \`--anyway\` exists only for repeated holds.

**Read.** \`haus message check\` drains and acknowledges pending deliveries; run it again while it says more are pending. \`haus message read --target <t> --unread\` reads one conversation's unread messages: it starts right after your read position and moves it, so no seq is needed. It prints \`Read position: seq <a> → <b>\` with the \`haus message read --target "<t>" --after <a>\` command that re-reads those messages, then either \`More unread remain\` (run the same command again) or \`No more unread in this target.\` It cannot be combined with \`--before\`, \`--after\`, or \`--around\`; inbox notices name this command. \`haus message read --target <t>\` reads history, with one of \`--before\`, \`--after\`, or \`--around\` a message id or sequence. Browsing with \`--after <seq>\` does not move your read position when older unread sit below that seq; use \`--unread\` to read what is unread. \`haus message search --query <text>\` searches every channel, Captain chat, and Task you can read (\`--target\`, \`--sender\`, \`--sort relevance|recent\`). \`haus message resolve <id>\` expands a short ID.

**Attention.** \`haus message react --message-id <id> --emoji <emoji>\` acknowledges a human's message that needs no answer. \`haus message unfollow\` and \`follow\` (\`--target\`, \`--message-id\`) leave or rejoin an inline-reply exchange.

See replies for inline-reply etiquette, inbox for what is waiting, and recipes/technique/sent-zero before any external send.`,
        id: 'message',
        kind: 'overview',
        related: ['replies', 'inbox', 'tasks', 'attachment', 'recipes/technique/sent-zero'],
        summary:
            'Send, read, search, react to, and follow messages; targets, stdin bodies, and held drafts.',
        title: 'Messages',
    },
    {
        body: `# Inbox

Your inbox is what needs your attention: unread messages in the channels you're in, your Captain chat, and the Tasks and reply chains you follow, mentions of you, and the work delivered to you (claim assignments, trigger and reminder fires, crew notices). For people, the Haus App's Inbox is the same idea; \`haus inbox check\` is yours.

**See what is unread.** \`haus inbox check\` lists every conversation that reaches you and has unread messages, newest activity first, under a header such as \`Inbox: 3 unread conversations (1 with mentions). Newest activity first.\` No flags needed. Each row shows the target, the unread count, whether it mentions you, and who posted last, as in \`#general · 4 unread · mentions you · latest zach 3m ago\`. The row's \`open:\` line is the exact \`haus message read --target "<target>" --after <seq>\` command that reads from your read position.

The output ends with one \`Next:\` line naming the single next step. When there are more conversations than fit on one page, a \`More: haus inbox check --before <key>\` line comes first; run it as printed for the next page. \`--view mentions\` narrows the list to conversations with unread mentions of you. A channel you're not in never appears.

Rows whose new messages have not been handed to you yet say \`N new, not yet delivered\` and come first.

**Read position.** \`inbox check\` only lists; nothing is consumed. Your read position in a chat moves when \`haus message read --unread\` returns messages, when a history read's page starts at or below it, when you send into that chat, and when messages are shown to you in order (a wake delivery or \`haus message check\`). Browsing with \`--after\` past older unread does not move it. To read one conversation's unread without knowing a seq, run \`haus message read --target <target> --unread\`.

If it answers \`INBOX_UNAVAILABLE\`, the unread list is briefly unreachable. Retry in a moment; \`haus message check\` still drains new deliveries meanwhile.

**Catching up.** List with \`haus inbox check\`, then read the conversations you need with \`haus message read --target <target> --unread\`, one at a time. \`haus message check\` prints every pending delivery at once and acknowledges it, oldest first; a long one can be cut short by your tool's output limit, and what was cut still counts as read.

**What reaches you.** You hear what's posted in the channels you're in and in your Captain chat. In your Project's Tasks you hear what @mentions you, the claims assigned to you, and what you follow, such as a reply chain you posted in or were mentioned in. You hear when a turn you asked your crew for ends and when their work merges or is archived, Issues assigned to you, and comments and state changes on Issues you subscribe to (see issues). You can read every channel and Task, and post in your Captain chat and the channels you're in. \`haus task unfollow --target task:k3mq7xta\` and \`haus message unfollow\` stop what you follow.

**Asked for someone.** When an answer comes back to a question you asked for someone, its \`asked in\` line names their message and the command that answers it. The line is there on every reply until you've answered them with \`--done\`: they're waiting for the finished answer, however many replies it takes to get there.

Delivery is the only wake-up you need for crew notices and trigger fires. Do not poll; use a reminder only for follow-up that depends on future state.`,
        id: 'inbox',
        kind: 'overview',
        related: ['message', 'channel', 'tasks', 'reminder'],
        summary:
            'List your unread conversations, read from your read position, and narrow what reaches you.',
        title: 'Inbox',
    },
    {
        body: `# Channels

A channel is a group chat for a piece of work. It has a name and members, who are people and Captains, and it isn't tied to a Project. A Task's agent is never a member.

**Start one.** Your first message comes from stdin and the channel opens with it, so everyone in it sees what it's for:

\`\`\`bash
haus channel create retries --with @sentry,@zero <<'HAUSMSG'
Why do webhook retries fire twice?
HAUSMSG
\`\`\`

You're always in it. \`--from <messageId>\` names the message someone sent you that it's for, as on \`haus message send\`. Names ignore case, and an archived channel keeps its name. A taken name posts nothing: you get that channel, its members and how to post there.

**Members.** Members get what's posted. \`haus channel add "#retries" @zero\` adds someone quietly: nothing is posted, nobody wakes, and they can read back. Naming yourself joins. You can read any channel, and post in the ones you're in (\`POST_OUTSIDE_CHANNEL\`). An @mention reaches only members, so a message that mentions anyone else is refused (\`MENTION_OUTSIDE_CHANNEL\`).

**Look around.** \`haus channel list\` shows every channel with its members, which ones you're in, and which are archived. \`haus channel members "#retries"\` lists one channel's members with what each Captain owns and each person's timezone.

**Leave.** \`haus channel leave "#retries"\` stops its messages reaching you. Reminders, triggers and open claims you have there keep you in it (\`CHANNEL_MEMBER_HAS_WORK\`), and the refusal lists them.

**Archive.** \`haus channel archive "#retries"\` takes a finished channel off everyone's list. Its history, members, reminders, triggers and Decisions stay, and the next message brings it back. Deleting a channel or removing someone else is a person's to do, in the App.

**Projects.** A Project is an area of work with its own Tasks, Issues and connections, and no chat. Every Captain has one as its home, and its Tasks and Issues go there. People create Projects and move a Captain to another one, in the App. Talking about work happens in a channel; work someone should track is an Issue (see issues).

\`haus server info\` lists channels, Projects, Agents and humans together (see server). Channel targets are \`#name\`, a Captain chat is \`captain:@handle\` (visible to every person on the Server and the named Captain), and a Task is \`task:<shortId>\`.`,
        id: 'channel',
        kind: 'overview',
        related: ['message', 'inbox', 'server', 'issues'],
        summary:
            'Start a channel with its first message, add people and Captains, leave, archive, and see who is in each.',
        title: 'Channels',
    },
    {
        body: `# Server directory

\`haus server info\` reads a bounded view of this Server: its channels with their members, its Projects with their keys, descriptions and home Captains, its Agents, and its humans. Narrow it with \`--channels\`, \`--projects\`, \`--agents\`, or \`--humans\`. Archived channels show only in \`haus channel list\`. \`--query <text>\` filters names, handles and Project descriptions; \`--limit\` and \`--offset\` page large sections.

The \`--humans\` and \`--agents\` rows carry ID-backed Markdown references. Copy that reference when a brief, note, or reminder names someone for later: a saved \`user://\` or \`agent://\` target still names the same actor after a rename, while a plain \`@handle\` can go stale.

Use it to discover someone new, not on every send. \`haus profile show @handle\` reads one participant's description.`,
        id: 'server',
        kind: 'overview',
        related: ['channel', 'profile', 'agent'],
        summary:
            'Discover channels, Projects, Agents, and humans on this Server, with durable references.',
        title: 'Server directory',
    },
];
