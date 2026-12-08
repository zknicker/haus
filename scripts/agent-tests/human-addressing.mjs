export function humanMentionLink(userId) {
    return `user://${encodeURIComponent(userId)}`;
}

export function mentionsHuman(content, userId) {
    return typeof content === 'string' && content.includes(`(${humanMentionLink(userId)})`);
}

export function humanAddressingReason(message, userId) {
    if (mentionsHuman(message?.content, userId)) {
        return 'mention';
    }
    const parent = message?.reply?.parent?.author;
    return parent?.kind === 'human' && parent.userId === userId ? 'reply' : null;
}

export function answerPlacement({ channelId, questionId }) {
    return { chatId: channelId, answerChatId: channelId, replyToMessageId: questionId };
}

export function humanAuthorId(message) {
    if (message?.author?.kind !== 'human') {
        throw new Error('Expected a message authored by the evaluating human.');
    }
    return message.author.userId;
}
