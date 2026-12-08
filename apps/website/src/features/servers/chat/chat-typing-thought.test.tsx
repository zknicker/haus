import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChatTypingStrip } from './chat-typing-indicator.tsx';
import {
    chatTypingThoughtDelay,
    chatTypingThoughtHoldMs,
    normalizeChatTypingThoughtText,
    resolveChatTypingThought,
    resolveChatTypingThoughtArrival,
    shownChatTypingThought,
    visibleChatTypingThought,
} from './chat-typing-thought.ts';

const engaged = [{ agentId: 'agt_juniper', runId: 'run_here' }];
const juniper = { agentId: 'agt_juniper', avatarUrl: null, displayName: 'Juniper' };
const earlier = { agentId: 'agt_juniper', id: 1, runId: 'run_here', text: 'Reading the chart' };
const newer = { agentId: 'agt_juniper', id: 2, runId: 'run_here', text: 'Comparing weekends' };
const building = {
    agentId: 'agt_juniper',
    id: 3,
    runId: 'run_here',
    text: 'Checking the build status',
};
const onScreen = { hideAt: 15_480, shownAt: 10_000, thought: building };

test('a thought shows only while the run engaging this Chat lasts', () => {
    expect(
        resolveChatTypingThought(
            engaged,
            { agentId: 'agt_juniper', runId: 'run_here', text: 'Checking Halloween bids' },
            1
        )
    ).toEqual({
        agentId: 'agt_juniper',
        id: 1,
        runId: 'run_here',
        text: 'Checking Halloween bids',
    });
    expect([
        resolveChatTypingThought(
            engaged,
            { agentId: 'agt_juniper', runId: 'run_elsewhere', text: 'x' },
            2
        ),
        resolveChatTypingThought(engaged, { agentId: 'agt_cove', runId: 'run_here', text: 'x' }, 3),
        visibleChatTypingThought([], earlier),
        visibleChatTypingThought([{ agentId: 'agt_juniper', runId: 'run_next' }], earlier),
        visibleChatTypingThought(engaged, null),
    ]).toEqual([null, null, null, null, null]);
    expect(visibleChatTypingThought(engaged, earlier)).toBe(earlier);
});

test('a bubble holds longer for longer lines, and bubbles start a shortest hold apart', () => {
    expect(
        [
            'Checking the forecast',
            'Still digging through the Bun changelog for breakage',
            'one two three four five six seven eight nine ten eleven twelve',
        ].map(chatTypingThoughtHoldMs)
    ).toEqual([5000, 6300, 7500]);
    expect([
        chatTypingThoughtDelay(null, 10_000),
        chatTypingThoughtDelay(10_000, 11_000, false),
        chatTypingThoughtDelay(10_000, 11_000, true),
        chatTypingThoughtDelay(10_000, 14_900),
        chatTypingThoughtDelay(10_000, 15_000),
    ]).toEqual([0, 4000, 0, 100, 0]);
});

test('a repeated line extends its bubble up to twelve seconds; anything else shows anew', () => {
    expect(
        resolveChatTypingThoughtArrival(
            onScreen,
            { ...building, text: 'checking the build status.' },
            11_500
        )
    ).toEqual({ hideAt: 16_500, kind: 'extend' });
    expect(
        resolveChatTypingThoughtArrival({ ...onScreen, hideAt: 20_000 }, building, 20_000)
    ).toEqual({
        hideAt: 22_000,
        kind: 'extend',
    });
    expect(
        resolveChatTypingThoughtArrival({ ...onScreen, hideAt: 22_000 }, building, 21_000)
    ).toEqual({
        kind: 'absorb',
    });
    expect([
        resolveChatTypingThoughtArrival(null, building, 20_000),
        resolveChatTypingThoughtArrival(
            onScreen,
            { ...building, text: 'Reading the CI log' },
            11_000
        ),
        resolveChatTypingThoughtArrival(onScreen, { ...building, runId: 'run_next' }, 11_000),
        resolveChatTypingThoughtArrival(onScreen, { ...building, agentId: 'agt_cove' }, 11_000),
    ]).toEqual([{ kind: 'show' }, { kind: 'show' }, { kind: 'show' }, { kind: 'show' }]);
    expect(
        ["  I'm checking the  Build status. ", 'OK, checking the build status'].map(
            normalizeChatTypingThoughtText
        )
    ).toEqual(['im checking the build status', 'ok checking the build status']);
});

test('hovering recalls the latest thought of the engagement, or holds the live one', () => {
    expect([
        shownChatTypingThought({ latest: earlier, live: null }, false),
        shownChatTypingThought({ latest: earlier, live: null }, true),
        shownChatTypingThought({ latest: earlier, live: earlier }, true),
        shownChatTypingThought({ latest: newer, live: newer }, true),
        shownChatTypingThought({ latest: newer, live: null }, true),
        shownChatTypingThought({ latest: null, live: null }, true),
    ]).toEqual([null, earlier, earlier, newer, newer, null]);
});

test('the strip shows a live thought only while someone is typing, and adds no tab stop', () => {
    const live = renderToStaticMarkup(
        <ChatTypingStrip thoughts={{ latest: earlier, live: earlier }} typists={[juniper]} />
    );
    const idle = renderToStaticMarkup(
        <ChatTypingStrip thoughts={{ latest: earlier, live: earlier }} typists={[]} />
    );
    const recalled = renderToStaticMarkup(
        <ChatTypingStrip thoughts={{ latest: earlier, live: null }} typists={[juniper]} />
    );
    expect([
        live.includes('Reading the chart'),
        live.includes('data-typist-avatar="agt_juniper"'),
        idle.includes('Reading the chart'),
        recalled.includes('data-slot="chat-typing-thought"'),
        recalled.includes('data-slot="chat-typing-recall"'),
        recalled.includes('tabindex'),
    ]).toEqual([true, true, false, false, true, false]);
});
