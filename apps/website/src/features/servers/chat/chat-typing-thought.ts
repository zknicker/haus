import type { AgentThoughtEvent, ChatEngagement } from '@haus/api';
import { isEngagedActivity } from './chat-typing-launch.ts';

export interface ChatTypingThought {
    agentId: string;
    id: number;
    runId: string;
    text: string;
}

export const chatTypingThoughtTiming = { enterMs: 480, exitMs: 180 } as const;

export const chatTypingThoughtHoldRangeMs = { max: 7500, min: 5000 } as const;

export function chatTypingThoughtHoldMs(text: string) {
    const words = text.split(/\s+/u).filter(Boolean).length;
    return Math.min(
        chatTypingThoughtHoldRangeMs.max,
        Math.max(chatTypingThoughtHoldRangeMs.min, 3500 + 350 * words)
    );
}

export const chatTypingThoughtMaxVisibleMs = 12_000;

export interface ChatTypingThoughtOnScreen {
    hideAt: number;
    shownAt: number;
    thought: ChatTypingThought;
}

export type ChatTypingThoughtArrival =
    | { hideAt: number; kind: 'extend' }
    | { kind: 'absorb' }
    | { kind: 'show' };

export function resolveChatTypingThoughtArrival(
    onScreen: ChatTypingThoughtOnScreen | null,
    next: Pick<ChatTypingThought, 'agentId' | 'runId' | 'text'>,
    now: number
) {
    if (
        !onScreen ||
        onScreen.thought.agentId !== next.agentId ||
        onScreen.thought.runId !== next.runId ||
        normalizeChatTypingThoughtText(onScreen.thought.text) !==
            normalizeChatTypingThoughtText(next.text)
    ) {
        return { kind: 'show' } satisfies ChatTypingThoughtArrival;
    }
    const hideAt = Math.min(
        now + chatTypingThoughtHoldMs(next.text),
        onScreen.shownAt + chatTypingThoughtMaxVisibleMs
    );
    return (
        hideAt > onScreen.hideAt ? { hideAt, kind: 'extend' } : { kind: 'absorb' }
    ) satisfies ChatTypingThoughtArrival;
}

export function normalizeChatTypingThoughtText(text: string) {
    return text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, '')
        .replace(/\s+/gu, ' ')
        .trim();
}

export const chatTypingThoughtSpacingMs = chatTypingThoughtHoldRangeMs.min;

export function chatTypingThoughtDelay(
    lastShownAt: number | null,
    now: number,
    firstOfEngagement = false
) {
    return lastShownAt === null || firstOfEngagement
        ? 0
        : Math.max(0, lastShownAt + chatTypingThoughtSpacingMs - now);
}

export function resolveChatTypingThought(
    engagements: readonly Pick<ChatEngagement, 'agentId' | 'runId'>[],
    event: Pick<AgentThoughtEvent, 'agentId' | 'runId' | 'text'>,
    id: number
) {
    return (
        isEngagedActivity(engagements, event)
            ? { agentId: event.agentId, id, runId: event.runId, text: event.text }
            : null
    ) satisfies ChatTypingThought | null;
}

export function visibleChatTypingThought(
    engagements: readonly Pick<ChatEngagement, 'agentId' | 'runId'>[],
    thought: ChatTypingThought | null
) {
    return (
        thought && isEngagedActivity(engagements, thought) ? thought : null
    ) satisfies ChatTypingThought | null;
}

export interface ChatTypingThoughts {
    latest: ChatTypingThought | null;
    live: ChatTypingThought | null;
}

export const chatTypingThoughtRecallLingerMs = 300;

export function shownChatTypingThought(thoughts: ChatTypingThoughts, recalled: boolean) {
    return thoughts.live ?? (recalled ? thoughts.latest : null);
}
