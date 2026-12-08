import { checkAgentVoice, describeViolation } from './agent-voice.mjs';

const harnessNoncePrefixes = ['agenttests_', 'agent-tests_'];
const seededRunPrefix = 'run_agenttests_';

export function agentVoiceViolations(messages) {
    const quotedSources = messages
        .filter((message) => !isModelAuthored(message))
        .map((message) => message.content ?? '');
    return messages.filter(isModelAuthored).flatMap((message) =>
        checkAgentVoice(message.content ?? '', { quotedSources }).map((violation) => ({
            ...violation,
            messageId: message.id,
        }))
    );
}

export function expectAgentVoice(expect, messages) {
    const violations = agentVoiceViolations(messages).map(
        (violation) => `${violation.messageId} ${describeViolation(violation)}`
    );
    const inspected = messages.filter(isModelAuthored).length;
    expect(violations, `agent voice (${inspected} model messages)`).toHaveLength(0);
}

export async function collectScenarioMessages(kit) {
    const messages = [];
    const channels = kit.transcript().chats.filter((chat) => chat.name !== null);
    for (const { id: chatId } of channels) {
        let beforeSequence;
        do {
            const page = await kit.trpc('chat.messages', {
                chatId,
                limit: 100,
                serverId: kit.serverId,
                ...(beforeSequence ? { beforeSequence } : {}),
            });
            messages.push(...page.messages);
            beforeSequence = page.nextBeforeSequence;
        } while (beforeSequence);
    }
    return messages;
}

function isModelAuthored(message) {
    if (message.author?.kind !== 'agent' || !message.runId) {
        return false;
    }
    const nonce = message.nonce ?? '';
    return !(
        message.runId.startsWith(seededRunPrefix) ||
        harnessNoncePrefixes.some((prefix) => nonce.startsWith(prefix))
    );
}
