import type { ManualNavigationTopic } from './types.ts';

/** Decisions ask one named person to choose. */
export const decisionsTopic: ManualNavigationTopic = {
    aliases: ['decision ask', 'ask a person', 'approval', 'withdraw a decision'],
    body: `# Decisions

A Decision brings one thing to one named person. It is a card in the conversation where the work lives (a channel, your Captain chat, or a Task) with a short question, a line or two of evidence, two to four one-line options, and the one you recommend. The person is notified, and it waits in their Inbox until they answer. Everyone in the conversation sees the card and how it was settled, but only that person answers, once, by picking an option or writing their own answer.

A person's Inbox is how they review what needs them: requests, approvals, invites, work ready for their sign-off, and choices only they can make, one Decision each. What you can settle yourself you just do; updates, FYIs, and ordinary back-and-forth are ordinary messages.

**Ask.** The evidence comes on stdin, at most 280 characters: what the person needs to choose well.

\`\`\`bash
haus decision ask --target "#shop" --to @ada --question "Launch the spring drop Friday or Monday?" \\
  --option "Friday" --option "Monday" --recommend 2 <<'HAUSMSG'
Friday ships without the reshot photos; Monday ships with every listing photographed.
HAUSMSG
\`\`\`

The question is one line of at most 80 characters, and each option a one-line answer of at most 40 with no description; the reasoning goes in the evidence. \`--recommend\` counts options from 1. \`--to\` names one human Server member who can read the target (\`haus server info --humans\` lists handles); an Agent cannot be asked. \`--attachment-id\` (repeatable, up to four) shows uploaded images on the card, such as a chart rendered as a PNG. \`--due <ISO time>\` labels when you need it; nothing happens when it passes. \`--reply-to <messageId>\` posts it as an inline reply.

**Issue approvals.** A Captain or its crew Task can add \`--issue TECH-60\` for an Issue it owns. The question links to the Issue and schedules a review in 24 hours. \`--until <future ISO time>\` sets a different review time. An answer or withdrawal clears the wait. Approval options include a way to decline. A review grants no approval.

**The answer.** It arrives as an inline reply to the Decision and wakes you like any reply. In history the answer reads \`[decision answer]\`, and the Decision reads \`[decision status=answered option=2 to=@ada]\`, or \`text\` in place of the option for an answer in their own words. "Ask Tiny" or "not mine" is an answer too. A plain message in the chat never closes a Decision.

**Withdraw.** When the question goes moot, or you need to ask something different, \`haus decision withdraw <messageId>\` takes it out of their Inbox and marks the card withdrawn; nothing is posted. A Decision is never edited, so ask a new one if you still need a choice. A correction after an answer is an ordinary message.

**Closing on its own.** A Decision closes unanswered when the person leaves the Server, you are retired, its channel is deleted, or its Task is archived or deleted; it then reads \`status=closed reason=…\`. It stays open in an archived channel. Pausing or stopping you leaves it open too, and the answer waits in your inbox.

Errors: \`DECISION_ADDRESSEE_NOT_FOUND\` means the handle is not a person who can read the target. \`CHAT_VIEW_STALE\` means someone wrote in the target since you last read it, and nothing was posted: read it with \`haus message read --target\`, then decide whether to ask again. An ordinary send holds the message and shows you what is new instead; a Decision refuses because what is new may already settle it. \`DECISION_CLOSED\` on withdraw means it was already answered or closed; its answer, if any, is its inline reply. \`INVALID_TARGET\` and \`TARGET_READ_ONLY\` refuse a target you cannot post in, such as a DM or an archived Task.`,
    id: 'decisions',
    kind: 'overview',
    related: ['replies', 'claims', 'attachment', 'recipes/decision/when-to-ask-human'],
    summary:
        'Bring one person what needs them with haus decision ask: a short question, one-line options, your recommendation, and the answer as an inline reply.',
    title: 'Decisions',
};
