import type { AgentActivityCategory, AgentActivityEvent, ChatEngagement } from '@haus/api';

export type ChatTypingFace = '🤔' | '🧐' | '🤓' | '🫣' | '😤' | '🫡' | '🙂‍↕️' | '😵‍💫' | '😊' | '👀';

export const chatTypingThinkingFace = '🤔';
export const chatTypingFailedFace = '😵‍💫';
export const chatTypingSentFace = '😊';
export const chatTypingReadFace = '👀';

const startedFaces: Partial<Record<AgentActivityCategory, ChatTypingFace>> = {
    browsing: '🫣',
    editing_files: '😤',
    reading_files: '🧐',
    running_command: '🫡',
    searching_web: '🤓',
    thinking: chatTypingThinkingFace,
    using_tool: '🙂‍↕️',
};

export function resolveChatTypingFace(
    event: Pick<AgentActivityEvent, 'category' | 'phase'>
): ChatTypingFace | null {
    if (event.phase === 'failed') {
        return chatTypingFailedFace;
    }
    return event.phase === 'started' ? (startedFaces[event.category] ?? null) : null;
}

export function isEngagedActivity(
    engagements: readonly Pick<ChatEngagement, 'agentId' | 'runId'>[],
    event: Pick<AgentActivityEvent, 'agentId' | 'runId'>
) {
    return engagements.some(
        (engagement) => engagement.agentId === event.agentId && engagement.runId === event.runId
    );
}

export interface ChatTypingThinkingLedger {
    launched: Set<string>;
}

export function syncChatTypingThinking(
    ledger: ChatTypingThinkingLedger,
    chatId: string,
    engagements: readonly Pick<ChatEngagement, 'agentId' | 'runId'>[]
): number {
    const current = new Set(engagements.map((engagement) => thinkingKey(chatId, engagement)));
    for (const key of ledger.launched) {
        if (key.startsWith(`${chatId}:`) && !current.has(key)) {
            ledger.launched.delete(key);
        }
    }
    let appeared = 0;
    for (const key of current) {
        if (!ledger.launched.has(key)) {
            ledger.launched.add(key);
            appeared += 1;
        }
    }
    return appeared;
}

export function admitChatTypingThinking(
    ledger: ChatTypingThinkingLedger,
    chatId: string,
    engagement: Pick<ChatEngagement, 'agentId' | 'runId'>
): boolean {
    const key = thinkingKey(chatId, engagement);
    if (ledger.launched.has(key)) {
        return false;
    }
    ledger.launched.add(key);
    return true;
}

function thinkingKey(chatId: string, engagement: Pick<ChatEngagement, 'agentId' | 'runId'>) {
    return `${chatId}:${engagement.agentId}:${engagement.runId}`;
}

export const chatTypingLaunchIntervalMs = 350;
export const chatTypingLaunchMinGapMs = 200;
export const chatTypingLaunchCap = 6;

export interface ChatTypingLaunchGate {
    inFlight: number;
    lastFace: ChatTypingFace | null;
    lastLaunchAt: number | null;
}

export function admitChatTypingLaunch(
    state: ChatTypingLaunchGate,
    now: number,
    face: ChatTypingFace
): number | null {
    if (state.inFlight >= chatTypingLaunchCap) {
        return null;
    }
    const since = state.lastLaunchAt === null ? Number.POSITIVE_INFINITY : now - state.lastLaunchAt;
    if (face === state.lastFace && since < chatTypingLaunchIntervalMs) {
        return null;
    }
    if (priorityFaces.has(face)) {
        return Math.max(0, chatTypingLaunchMinGapMs - since);
    }
    return since >= chatTypingLaunchIntervalMs ? 0 : null;
}

const priorityFaces = new Set<ChatTypingFace>([
    chatTypingSentFace,
    chatTypingFailedFace,
    chatTypingReadFace,
]);

export interface ChatTypingLaunchPath {
    durationMs: number;
    dx: number;
    rise: number;
    rotate: number;
}

export function planChatTypingLaunch(
    previousDirection: 1 | -1,
    random: () => number = Math.random
): ChatTypingLaunchPath {
    const direction = random() < 0.72 ? -previousDirection : previousDirection;
    const between = (min: number, max: number) => min + random() * (max - min);
    return {
        dx: direction * between(8, 24),
        durationMs: between(900, 1100),
        rise: between(42, 70),
        rotate: direction * between(6, 16),
    };
}
