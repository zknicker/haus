import {
    AGENT_TURN_TRIGGER_PREVIEW_MAX_LENGTH,
    type AgentTurnTrigger,
    type AgentTurnTriggerPreview,
    isBatchedChatlessInboxSource,
} from '@haus/api';

const claimAssignmentKeyPattern = /^claim-assign:([^:]+):\d+$/u;

export interface AgentTurnTriggerRecord {
    readonly agentId?: string;
    readonly chatId: string | null;
    readonly runId?: string;
    readonly source: string;
    readonly summary?: string | null;
    readonly visible: boolean;
    readonly workId: string;
}

export type AgentTurnTriggerPreviews = ReadonlyMap<string, AgentTurnTriggerPreview>;

export type AgentTurnIssueTriggers = ReadonlyMap<
    string,
    Extract<AgentTurnTrigger, { kind: 'issue' }>
>;

const noPreviews: AgentTurnTriggerPreviews = new Map();

export function agentTurnTrigger(
    record: AgentTurnTriggerRecord | null,
    previews: AgentTurnTriggerPreviews = noPreviews,
    issues: AgentTurnIssueTriggers = new Map()
) {
    if (!record) {
        return null;
    }
    if (record.source === 'subagent') {
        return { kind: 'subagent' } satisfies AgentTurnTrigger | null;
    }
    if (record.source === 'crew_finish') {
        return { kind: 'private' } satisfies AgentTurnTrigger | null;
    }
    if (record.source === 'memory_tidy') {
        return {
            kind: 'memory_tidy',
            summary: record.summary ?? null,
        } satisfies AgentTurnTrigger | null;
    }
    if (isBatchedChatlessInboxSource(record.source)) {
        return issues.get(record.workId) ?? null;
    }
    const trigger = triggerFor(record, previews);
    if (!trigger) {
        return null;
    }
    return (record.visible ? trigger : { kind: 'private' }) satisfies AgentTurnTrigger | null;
}

export function agentTurnTriggerMessageRef(record: AgentTurnTriggerRecord | null) {
    if (!record?.visible) {
        return null;
    }
    const trigger = triggerFor(record, noPreviews);
    return (
        trigger && (trigger.kind === 'message' || trigger.kind === 'claim')
            ? { chatId: trigger.chatId, messageId: trigger.messageId }
            : null
    ) satisfies { chatId: string; messageId: string } | null;
}

function triggerFor(
    { chatId, source, workId }: AgentTurnTriggerRecord,
    previews: AgentTurnTriggerPreviews
) {
    if (chatId === null) {
        return null;
    }
    if (source === 'human' || source.startsWith('agent:')) {
        return {
            author: source === 'human' ? 'human' : 'agent',
            chatId,
            kind: 'message',
            messageId: workId,
            preview: previews.get(workId) ?? null,
        } satisfies AgentTurnTrigger | null;
    }
    switch (source) {
        case 'claim_assignment': {
            const messageId = claimAssignmentKeyPattern.exec(workId)?.[1];
            return (
                messageId
                    ? { chatId, kind: 'claim', messageId, preview: previews.get(messageId) ?? null }
                    : null
            ) satisfies AgentTurnTrigger | null;
        }
        case 'reminder':
            return { chatId, kind: 'reminder' } satisfies AgentTurnTrigger | null;
        case 'trigger':
            return { chatId, kind: 'trigger' } satisfies AgentTurnTrigger | null;
        case 'pull_request':
            return { chatId, kind: 'pull_request' } satisfies AgentTurnTrigger | null;
        case 'onboarding':
            return { chatId, kind: 'onboarding' } satisfies AgentTurnTrigger | null;
        case 'greeting':
            return { chatId, kind: 'greeting' } satisfies AgentTurnTrigger | null;
        default:
            return null;
    }
}

const highSurrogateAtEnd = /[\uD800-\uDBFF]$/u;

export function previewHead(content: string) {
    if (content.length <= AGENT_TURN_TRIGGER_PREVIEW_MAX_LENGTH) {
        return content;
    }
    const head = content.slice(0, AGENT_TURN_TRIGGER_PREVIEW_MAX_LENGTH);
    return highSurrogateAtEnd.test(head) ? head.slice(0, -1) : head;
}
