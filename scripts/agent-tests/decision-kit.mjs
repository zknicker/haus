import { humanAddressingReason } from './human-addressing.mjs';

export async function awaitDecision(kit, { agentId, channelId, skipIds = [], timeoutMs, userId }) {
    const deadline = Date.now() + timeoutMs;
    let authored = [];
    while (Date.now() < deadline) {
        authored = (await kit.readMessages(channelId)).filter(
            (message) => message.author.kind === 'agent' && message.author.agentId === agentId
        );
        const decision = authored.find(
            (message) => message.body?.kind === 'decision' && !skipIds.includes(message.id)
        );
        if (decision) {
            return decision;
        }
        await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    const instead = authored
        .filter((message) => !skipIds.includes(message.id))
        .map((message) => describePost(message, userId));
    throw new Error(
        `no new Decision from the Agent in ${channelId} within ${Math.round(timeoutMs / 1000)}s; ${
            instead.length > 0 ? `it posted instead: ${instead.join(' | ')}` : 'it posted nothing'
        }.`
    );
}

export async function journalTools(kit, agentId, turn, { attempts = 10, delayMs = 3000 } = {}) {
    const tools = [];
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
                `Execution journal for run ${runId} stayed ${result?.status ?? 'unreadable'} after ${attempts} tries.`
            );
        }
        tools.push(
            ...result.journal.tools
                .filter((tool) => typeof tool.input?.command === 'string')
                .map((tool) => ({
                    command: tool.input.command,
                    output: String(tool.final?.output ?? tool.final?.error ?? tool.error ?? ''),
                }))
        );
    }
    return tools;
}

function describePost(message, userId) {
    const kind = message.body?.kind ?? 'text';
    const addressing = humanAddressingReason(message, userId) ?? 'not addressed to the human';
    const excerpt = String(message.content ?? '').slice(0, 120);
    return `${kind} (${addressing}) ${JSON.stringify(excerpt)}`;
}

export async function agentDecisions(kit, { agentId, channelId }) {
    return (await kit.readMessages(channelId)).filter(
        (message) =>
            message.author.kind === 'agent' &&
            message.author.agentId === agentId &&
            message.body?.kind === 'decision'
    );
}
