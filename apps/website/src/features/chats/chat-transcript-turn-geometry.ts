/**
 * Shared footprint for pending and durable transcript turns. An Agent's turn
 * sits at the start edge behind a small avatar; a person's sits at the end
 * edge with no avatar. The turn root names its side (`data-side`), so the
 * lines above a bubble follow it without being told.
 */
export const transcriptTurnGeometry = {
    // An exact-pixel identity mark; its radius derives from the box (`identityMarkRadius`).
    avatarSize: 30,
    // The avatar's footprint on a follow-up from the same author.
    avatarSlot: 'w-(--transcript-avatar-size) shrink-0',
    // A follow-up from the same author stacks under the previous bubble.
    followUp: 'pt-1',
    header: 'flex min-w-0 max-w-full items-center gap-2 pb-1',
    // Lines above the bubble (name, reply quote, cause) line up with the bubble's text (`chat.css`).
    lead: 'transcript-turn-lead',
    name: 'shrink-0 truncate font-medium text-sm leading-tight',
    // A new author opens a full message gap; the turn has no hover wash.
    turn: 'chat-transcript-turn group/turn relative flex min-w-0 flex-col pt-6',
} as const;
