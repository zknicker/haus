import { afterAll, beforeAll } from 'bun:test';

export function installFrameClock() {
    const browser = globalThis as Record<string, unknown>;
    const { cancelAnimationFrame, matchMedia, requestAnimationFrame } = browser;
    const frames = new Map<number, FrameRequestCallback>();
    let lastFrame = 0;
    let now = 0;
    const readRealNow = performance.now;
    beforeAll(() => {
        browser.requestAnimationFrame = (callback: FrameRequestCallback) => {
            lastFrame += 1;
            frames.set(lastFrame, callback);
            return lastFrame;
        };
        browser.cancelAnimationFrame = (frame: number) => frames.delete(frame);
        performance.now = () => now;
        browser.matchMedia = () => Object.assign(new EventTarget(), { matches: false });
    });
    afterAll(() => {
        performance.now = readRealNow;
        Object.assign(browser, { cancelAnimationFrame, matchMedia, requestAnimationFrame });
    });
    return {
        pending: () => frames.size > 0,
        play(elapsedMs: number) {
            const due = [...frames.values()];
            frames.clear();
            now += elapsedMs;
            for (const frame of due) {
                frame(now);
            }
        },
    };
}
