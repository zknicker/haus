/**
 * The first input of a session that takes over a conversation another runtime held, so the Agent
 * goes on instead of starting over.
 */
export function composeCarriedConversation(conversation: string) {
    return [
        'Haus moved you to a new runtime. This is your own conversation up to now, kept as text: a summary of the older part when there was one, then what followed. It already happened, so messages it shows you sending were sent, and long tool results are cut short.',
        '<conversation>',
        conversation,
        '</conversation>',
    ].join('\n');
}
