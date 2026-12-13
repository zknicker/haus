export const transcriptTurnGeometry = {
    avatarSize: 30,
    avatarSlot: 'w-(--transcript-avatar-size) shrink-0',
    followUp: 'pt-1',
    header: 'flex min-w-0 max-w-full items-center gap-2 pb-1',
    lead: 'transcript-turn-lead',
    name: 'shrink-0 truncate font-semibold text-sm leading-tight',
    turn: 'chat-transcript-turn group/turn relative flex min-w-0 flex-col pt-6',
} as const;
