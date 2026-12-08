export function classifyPlacement(message, { channelId, requestId, taskChatIds = [] }) {
    if (message.chatId === channelId) {
        return asSet(requestId).has(message.reply?.rootMessageId) ? 'inline-reply' : 'top-level';
    }
    return asSet(taskChatIds).has(message.chatId) ? 'task' : 'elsewhere';
}

export function findResultPost(messages, predicate) {
    return messages.findLast(predicate) ?? null;
}

export function parseDoneSends(commands) {
    return commands.flatMap((command) =>
        shellStatements(command).flatMap(({ bodies, logical }) => doneSendsIn(logical, bodies))
    );
}

function shellStatements(command) {
    const lines = command.split('\n');
    const statements = [];
    let index = 0;
    while (index < lines.length) {
        let logical = lines[index];
        while (/\\\s*$/u.test(logical) && index + 1 < lines.length) {
            index += 1;
            logical = `${logical.replace(/\\\s*$/u, ' ')}${lines[index]}`;
        }
        index += 1;
        const bodies = [];
        for (const [, , delimiter] of logical.matchAll(heredocPattern())) {
            const end = lines.findIndex((line, at) => at >= index && line.trim() === delimiter);
            const stop = end === -1 ? lines.length : end;
            bodies.push(lines.slice(index, stop).join('\n').trim());
            index = stop + 1;
        }
        statements.push({ bodies, logical });
    }
    return statements;
}

function doneSendsIn(logical, bodies) {
    const sends = [];
    let heredocIndex = 0;
    for (const segment of logical.split(/&&|\|\||;|\|/u)) {
        const ownsHeredoc = heredocPattern().test(segment);
        const fallback = bodies.length === 1 ? bodies[0] : '';
        const body = ownsHeredoc ? (bodies[heredocIndex] ?? '') : fallback;
        heredocIndex += ownsHeredoc ? 1 : 0;
        const flags = segment.replace(heredocPattern(), ' ');
        if (/\bhaus\s+message\s+send\b/u.test(flags) && /(?:^|\s)--done(?=\s|=|$)/u.test(flags)) {
            sends.push({
                body,
                replyTo: parseFlag(flags, '--reply-to'),
                target: parseFlag(flags, '--target'),
            });
        }
    }
    return sends;
}

export function wordCount(text) {
    return text.split(/\s+/u).filter(Boolean).length;
}

export async function readPlacement(kit, turn, { agentId, channelId, requestIds }) {
    const page = await kit.trpc('chat.messages', {
        chatId: channelId,
        limit: 100,
        serverId: kit.serverId,
    });
    const context = { channelId, requestId: requestIds };
    const channelPosts = (await turn.authoredMessagesIn(channelId)).filter(
        (message) => message.chatId === channelId
    );
    const label = (message) => ({ label: classifyPlacement(message, context), message });
    const doneSends = parseDoneSends(await journalCommands(kit, agentId, turn));
    return { channelPosts: channelPosts.map(label), doneSends, page };
}

export async function journalCommands(kit, agentId, turn, { attempts = 10, delayMs = 3000 } = {}) {
    const commands = [];
    for (const runId of turn.runIds ?? [turn.runId]) {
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
            await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
        if (result?.status !== 'available') {
            throw new Error(
                `Execution journal for run ${runId} stayed ${result?.status ?? 'unreadable'} after ${attempts} tries; --done evidence is unavailable.`
            );
        }
        commands.push(
            ...result.journal.tools
                .map((tool) => tool.input?.command)
                .filter((command) => typeof command === 'string')
        );
    }
    return commands;
}

export function refersTo(replyTo, messageId) {
    const short = (id) => id.replace(/^msg_/u, '');
    return replyTo !== '' && short(messageId).startsWith(short(replyTo));
}

export function expectDoneToRequest(expect, placement, { requestIds = [] } = {}) {
    expect(placement.doneSends.length >= 1, '--done send found in the turn journal').toBe(true);
    const answering = placement.doneSends.filter(
        (send) => requestIds.length === 0 || requestIds.some((id) => refersTo(send.replyTo, id))
    );
    expect(
        answering.length >= 1,
        `--done send to the channel replying to the request (saw ${placement.doneSends.map((send) => `${send.target} reply-to=${send.replyTo || 'none'}`).join('; ')})`
    ).toBe(true);
}

export function expectSharedPlacement(expect, result) {
    expect(Boolean(result), 'result post in the channel').toBe(true);
    expect(result.label, 'result post placement').toBe('inline-reply');
}

function heredocPattern() {
    return /(?<!<)<<-?\s*(['"]?)([\w-]+)\1(?!<)/gu;
}

function parseFlag(flags, name) {
    const match = flags.match(
        new RegExp(`${name}(?:\\s+|=)(?:"([^"]*)"|'([^']*)'|([^\\s;&|<>]+))`, 'u')
    );
    return match ? (match[1] ?? match[2] ?? match[3]) : '';
}

function asSet(value) {
    if (value instanceof Set) {
        return value;
    }
    return new Set((Array.isArray(value) ? value : [value]).filter(Boolean));
}
