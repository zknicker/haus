import { describe, expect, jest, test } from 'bun:test';
import { currentOpenGesture, openIntentFromEvent, trackOpenGestures } from './open-gesture.ts';

const mac = /Mac/u.test(navigator.platform);
const command = mac ? { metaKey: true } : { ctrlKey: true };
const plain = { button: 0, ctrlKey: false, metaKey: false, shiftKey: false };

describe('openIntentFromEvent', () => {
    test('Command- or middle-click opens on the right', () => {
        expect(openIntentFromEvent({ ...plain, ...command })).toBe('right');
        expect(openIntentFromEvent({ ...plain, button: 1 })).toBe('right');
    });

    test('Shift opens a new window: Command-Shift-, middle-Shift-, and Shift-click', () => {
        expect(openIntentFromEvent({ ...plain, ...command, shiftKey: true })).toBe('newWindow');
        expect(openIntentFromEvent({ ...plain, button: 1, shiftKey: true })).toBe('newWindow');
        expect(openIntentFromEvent({ ...plain, shiftKey: true })).toBe('newWindow');
    });

    test('a plain or secondary click, and no event, is a plain open', () => {
        expect(openIntentFromEvent(plain)).toBe('auto');
        expect(openIntentFromEvent({ ...plain, button: 2 })).toBe('auto');
        expect(openIntentFromEvent(null)).toBe('auto');
        expect(
            openIntentFromEvent({ ...plain, ...(mac ? { ctrlKey: true } : { metaKey: true }) })
        ).toBe('auto');
    });
});

describe('trackOpenGestures', () => {
    test('reads the in-flight trusted click or Return until its dispatch ends', () => {
        jest.useFakeTimers();
        const listeners = new Map<string, (event: Event) => void>();
        const uninstall = trackOpenGestures({
            addEventListener: (type: string, listener: (event: Event) => void) =>
                listeners.set(type, listener),
            removeEventListener: (type: string) => listeners.delete(type),
        } as unknown as Window);
        const dispatch = (type: string, init: object, isTrusted = true) =>
            listeners.get(type)?.({ ...plain, isTrusted, type, ...init } as unknown as Event);
        try {
            dispatch('auxclick', { button: 1 });
            expect(currentOpenGesture()).toBe('right');
            dispatch('click', {}, false);
            expect(currentOpenGesture()).toBe('right');
            jest.runAllTimers();
            expect(currentOpenGesture()).toBe('auto');

            dispatch('pointerup', { shiftKey: true });
            expect(currentOpenGesture()).toBe('newWindow');
            jest.runAllTimers();

            dispatch('keydown', { ...command, key: 'Enter' });
            expect(currentOpenGesture()).toBe('right');
            jest.runAllTimers();
            dispatch('keydown', { ...command, key: 'k' });
            expect(currentOpenGesture()).toBe('auto');
        } finally {
            uninstall();
            jest.useRealTimers();
        }
        expect(currentOpenGesture()).toBe('auto');
        expect(listeners.size).toBe(0);
    });
});
