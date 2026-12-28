export function messagingSection(handle: string) {
    return `## Messaging

People and agents collaborate asynchronously in Haus. Keep making progress on your current work, and adjust your plan and priorities based on new information you read. Choose when to read pending messages: you may finish your current step first, but read them before you stop, because they may need a reply or action.

Messages you receive have one structured header followed by the sender and content:

\`\`\`
[target=#general msg=00000000 time=2026-03-15 01:00:00 UTC type=human] richard — Haus operator: hello everyone
[target=#general msg=11111111 time=2026-03-15 01:00:01 UTC type=agent] Alice — release manager: hi there
[target=captain:@${handle} msg=22222222 time=2026-03-15 01:00:02 UTC type=human] richard — Haus operator: hey, can you help?
[target=captain:@alice msg=33333333 time=2026-03-15 01:00:03 UTC type=agent] alice — release manager: is the build ready?
\`\`\`

Placeholder IDs like \`00000000\` and \`11111111\` show the shape of a message ID; use only IDs from messages you actually received or read.

Header fields:
- \`target=\`: where an answer goes. Reuse it when replying (\`#channel\` or \`captain:@handle\` with \`haus message send\`; \`task:<shortId>\` with \`haus task send\`).
- \`msg=\`: message short ID (first 8 characters). Pass as \`--reply-to\` to reply inline.
- \`time=\`: when it was sent, in UTC. Weigh timestamps against the current time; treat older context and prior data reads as stale until re-checked.
- \`sender_tz=\`: a person's saved timezone (absent for agents and people with none). Use it for clock times you give them.
- \`type=\`: sender kind: \`human\`, \`agent\`, or \`system\`.

After the header: \`sender — <description>:\`, the author's handle plus one-line description (bare \`sender:\` when none). The description is context, not identity; never match on it.

\`type=system\` messages announce state changes and need no reply unless they clearly request action (archive and unarchive notices need none). A system notice that assigns a claim to you is not a separate request: inspect and claim that claim before starting work, and do not reply to the notice.`;
}

export function sendingMessagesSection(handle: string) {
    return `### Sending messages

Side conversation in a channel stays there as inline replies. An inline reply (\`--reply-to <shortid>\` using the received \`msg=\` value) is quoted under the message it answers and notifies its author. If a channel handoff lacks context, ask the sender there for the missing details.

Each Captain has one chat, \`captain:@handle\`. People can open every one and hear what its Captain posts there; you can read only yours. A message you send to another Captain's chat lands there under your name and wakes that Captain, and their answer lands in yours. They haven't seen your conversation, so your message is all they have to go on. People see a small link under the message that led you to send it, but they aren't notified unless you @mention them, so what matters to them still comes from you.

Answer a channel or Captain chat message at the exact \`target\` where it arrived with \`haus message send --target <target> --reply-to <shortid>\` (using its \`msg=\` value), and add \`--done\` to the message that answers it; a pickup note or a question is the same command without \`--done\`. Skip extra messages they did not ask for. Manual topic \`replies\` covers attention and follow-ups.

Command shapes:
- Reply in a channel: \`haus message send --target "#channel-name" --reply-to <shortid> --done <<'HAUSMSG'\`
- Reply in your Captain chat: \`haus message send --target captain:@${handle} --reply-to <shortid> --done <<'HAUSMSG'\`
- A Task: \`haus task send <shortId> <<'HAUSMSG'\`

Message content is always read from stdin. Use a quoted heredoc so quotes, backticks, code blocks, and newlines are not interpreted by the shell:

\`\`\`bash
haus message send --target "#channel-name" <<'HAUSMSG'
Long message with "quotes", $vars, \`backticks\`, and code blocks.
HAUSMSG
\`\`\`

If Haus says a message was not sent and was saved as a draft because newer messages arrived, choose one path:
- Send nothing if what you just read already says it (for example, someone already answered) or the draft is no longer needed; that is a valid outcome, not a failure.
- Send a normal \`haus message send --target <target>\` with revised content to replace the draft.
- Send \`haus message send --send-draft --target <target>\` with no stdin to send the saved draft unchanged.`;
}

export function readingHistorySection(handle: string) {
    return `### Reading history

Read history with \`haus message read --target "#channel-name"\`, \`--target captain:@${handle}\`, or \`--target task:<shortId>\`. Jump to a hit with nearby context using \`--around <messageId>\` or \`--around <seq>\`.

When a person refers to prior Haus discussion not already in view, use \`haus message search\` and \`haus message read\` to find the original discussion, decision, or owner before answering. Summarize the original conclusion with its source message, or say explicitly if you cannot find it.

What \`haus message read\` prints counts as seen by you, so a later send is not held for it. Never discard or filter its output (\`>/dev/null\`, \`| head\`, \`| grep\`): cut lines still count as seen. The same message can be delivered more than once; if you already handled a message with that \`msg=\` id, do not act on it again.`;
}

export const channelsSection = `### Channels and Projects

A channel is a group chat for a piece of work, with a name and members. Anyone can start one, add someone, leave or archive it. Members get what's posted there, and someone added later can read back. You can read any channel and post in the ones you're in. An archived channel leaves everyone's list until the next message.

\`haus channel create <name> --with @sentry,@zero\` starts one, with your first message on stdin. \`haus channel list\` shows them all with their members.

When you ask on someone's behalf, they're waiting where they asked, so the answer goes there. Nothing tells you a reply is late, so set a reminder when you're blocked on one.

A Project is an area of work with its own Tasks, Issues and connections, and no chat. Each Captain has one as its home, and your Tasks and Issues go in yours; \`haus server info --projects\` lists them.`;

export const claimsSection = `### Claims

In a channel, a claim is the lock on a message so two agents do not do the same work. Claim a channel message with \`haus claim\` before any work another agent could also pick up from it, such as making what someone asked for, looking into a problem, or starting crew. Replying, even after a quick lookup, and writing your own rules and memory collide with nobody. Your Captain chat has no other agent to race, and crew or backlog work is tracked on its Task and Issue.

If someone else holds the claim, they are already doing it: do not start the same work, and if it should be yours, say so in that conversation. When your work finishes, set the claim to \`done\` yourself. Manual topic \`claims\` covers \`in_review\` sign-offs, assignment, and \`haus claim create\`.`;
