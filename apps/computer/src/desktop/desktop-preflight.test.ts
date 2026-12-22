import { expect, test } from 'bun:test';
import type { ScreenRefusal } from '@haus/api';
import { prepareScreen } from './desktop-preflight.ts';

function display(before: ScreenRefusal | null, after: ScreenRefusal | null, asleep = false) {
    const calls: string[] = [];
    const check = prepareScreen(new AbortController().signal, {
        readConsole: async () => {
            calls.push('read');
            return calls.length === 1 ? before : after;
        },
        isAsleep: async () => asleep,
        wake: async () => {
            calls.push('wake');
        },
    });
    return { calls, check };
}

test('a dimmed Mac can report locked even when CoreGraphics reports awake', async () => {
    const { calls, check } = display('locked', null);
    expect(await check).toBeNull();
    expect(calls).toEqual(['read', 'wake', 'read']);
});

test('the session after wake controls access, including a real lock or user switch', async () => {
    for (const refusal of ['locked', 'no-session', 'switched-out'] as const) {
        expect(await display('locked', refusal).check).toBe(refusal);
        expect(await display(null, refusal, true).check).toBe(refusal);
    }
});

test('leave an awake desktop, login screen or another user’s desktop alone', async () => {
    for (const state of [null, 'no-session', 'switched-out'] as const) {
        const { calls, check } = display(state, null, state !== null);
        expect(await check).toBe(state);
        expect(calls).toEqual(['read']);
    }
});
