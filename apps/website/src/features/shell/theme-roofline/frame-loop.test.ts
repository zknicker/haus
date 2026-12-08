import { afterEach, beforeEach, expect, test } from 'bun:test';
import { clockStart, type FrameMode, startFrameLoop } from './frame-loop.ts';

type Listener = (event: Event) => void;

function eventTarget() {
    const listeners = new Map<string, Set<Listener>>();
    return {
        addEventListener: (type: string, listener: Listener) => {
            listeners.set(type, (listeners.get(type) ?? new Set()).add(listener));
        },
        count: () => [...listeners.values()].reduce((sum, set) => sum + set.size, 0),
        dispatch: (type: string) => {
            for (const listener of listeners.get(type) ?? []) {
                listener({ type } as Event);
            }
        },
        removeEventListener: (type: string, listener: Listener) => {
            listeners.get(type)?.delete(listener);
        },
    };
}

let frames: Map<number, FrameRequestCallback>;
let frameWaiters: (() => void)[];
let focused: boolean;
let reduced: boolean;
let saved: Record<string, unknown>;
const globalNames = [
    'document',
    'window',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'IntersectionObserver',
    'MutationObserver',
] as const;
const docEvents = eventTarget();
const windowEvents = eventTarget();
const motionEvents = eventTarget();

beforeEach(() => {
    frames = new Map();
    frameWaiters = [];
    focused = true;
    reduced = false;
    let nextFrame = 1;
    const globals = globalThis as Record<string, unknown>;
    saved = Object.fromEntries(globalNames.map((name) => [name, globals[name]]));
    class InertObserver {
        observe() {}
        disconnect() {}
    }
    Object.assign(globals, {
        cancelAnimationFrame: (id: number) => frames.delete(id),
        document: {
            ...docEvents,
            documentElement: { classList: { contains: () => false } },
            hasFocus: () => focused,
            hidden: false,
        },
        IntersectionObserver: InertObserver,
        MutationObserver: InertObserver,
        requestAnimationFrame: (callback: FrameRequestCallback) => {
            frames.set(nextFrame, callback);
            for (const resolve of frameWaiters.splice(0)) {
                resolve();
            }
            return nextFrame++;
        },
        window: {
            ...windowEvents,
            matchMedia: () => ({
                ...motionEvents,
                get matches() {
                    return reduced;
                },
            }),
        },
    });
});

afterEach(() => {
    Object.assign(globalThis, saved);
});

function frameRequested() {
    return new Promise<void>((resolve) => frameWaiters.push(resolve));
}

function flushFrames() {
    const pending = [...frames.values()];
    frames.clear();
    for (const callback of pending) {
        callback(performance.now());
    }
}

function recorder() {
    const calls: [number, FrameMode][] = [];
    return { calls, draw: (time: number, mode: FrameMode) => calls.push([time, mode]) };
}

const target = {} as Element;
const always = { displayRate: () => false, ready: () => true };

test('draws on its own clock while focused, and holds its frame while blurred', async () => {
    const { calls, draw } = recorder();
    const loop = startFrameLoop(target, draw, always);
    flushFrames();
    expect(calls).toEqual([[clockStart, 'running']]);

    await frameRequested();
    flushFrames();
    const advanced = calls[1]?.[0] ?? clockStart;
    expect(advanced).toBeGreaterThan(clockStart);

    focused = false;
    windowEvents.dispatch('blur');
    flushFrames();
    expect(calls[2]).toEqual([advanced, 'held']);
    expect(frames.size).toBe(0);

    loop.wake();
    flushFrames();
    expect(calls[3]).toEqual([advanced, 'held']);
    loop.stop();
});

test('runs every display frame while asked, then returns to its beat, but never while blurred', () => {
    let burst = true;
    const { calls, draw } = recorder();
    const loop = startFrameLoop(target, draw, { displayRate: () => burst, ready: () => true });
    flushFrames();
    flushFrames();
    expect(calls).toHaveLength(2);
    expect(frames.size).toBe(1);

    burst = false;
    flushFrames();
    expect(calls).toHaveLength(3);
    expect(frames.size).toBe(0);
    loop.stop();

    focused = false;
    const blurred = recorder();
    const held = startFrameLoop(target, blurred.draw, {
        displayRate: () => true,
        ready: () => true,
    });
    flushFrames();
    expect(blurred.calls).toEqual([[clockStart, 'held']]);
    expect(frames.size).toBe(0);
    held.stop();
});

test('reduced motion gets one still frame, redrawn only when woken', () => {
    reduced = true;
    const { calls, draw } = recorder();
    const loop = startFrameLoop(target, draw, { ...always, displayRate: () => true });
    flushFrames();
    expect(frames.size).toBe(0);
    expect(calls).toEqual([[clockStart, 'still']]);

    loop.wake();
    flushFrames();
    expect(calls).toEqual([
        [clockStart, 'still'],
        [clockStart, 'still'],
    ]);
    loop.stop();
});

test('draws nothing until the caller is ready', () => {
    let ready = false;
    const { calls, draw } = recorder();
    const loop = startFrameLoop(target, draw, { displayRate: () => false, ready: () => ready });
    flushFrames();
    expect(calls).toEqual([]);

    ready = true;
    loop.wake();
    flushFrames();
    expect(calls).toEqual([[clockStart, 'running']]);
    loop.stop();
});

test('stopping cancels the next frame and removes every listener', () => {
    const loop = startFrameLoop(target, () => undefined, always);
    loop.stop();

    expect(frames.size).toBe(0);
    expect(docEvents.count() + windowEvents.count() + motionEvents.count()).toBe(0);
});
