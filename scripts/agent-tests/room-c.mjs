export function ownerSend(kit, chatId, content, { replyToMessageId } = {}) {
    return kit.trpc('chat.send', {
        attachmentIds: [],
        chatId,
        content,
        nonce: `agenttests_${kit.stamp}_${crypto.randomUUID()}`,
        serverId: kit.serverId,
        ...(replyToMessageId ? { replyToMessageId } : {}),
    });
}

export function expectSettled(expect, turn, label) {
    expect(turn.status, `${label} status`).toBe('completed');
    expect(turn.failureKind ?? 'none', `${label} failure kind`).toBe('none');
}

export async function postsAcrossChannel(kit, channelId, agentId, head = 0) {
    const own = (message) => message.author.kind === 'agent' && message.author.agentId === agentId;
    return (await kit.readMessages(channelId)).filter(
        (message) => own(message) && message.sequence > head
    );
}

export async function journaledSends(kit, agentId, { attempts = 10, delayMs = 3000 } = {}) {
    const turns = await kit.turns.listTurns(agentId);
    const sends = [];
    const unavailable = [];
    for (const { runId } of turns) {
        let result = null;
        for (let attempt = 1; attempt <= attempts; attempt += 1) {
            result = await kit.trpc('agent.executionJournal', {
                agentId,
                runId,
                serverId: kit.serverId,
            });
            if (result.status === 'available') {
                break;
            }
            await wait(delayMs);
        }
        if (result?.status !== 'available') {
            unavailable.push(runId);
            continue;
        }
        for (const tool of result.journal.tools) {
            const command = String(tool.input?.command ?? '');
            if (/\bmessage\s+send\b/u.test(command)) {
                sends.push({ command, runId });
            }
        }
    }
    return { sends, unavailable };
}

export function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
