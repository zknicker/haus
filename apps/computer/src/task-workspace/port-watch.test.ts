import { afterEach, expect, jest, test } from 'bun:test';
import { createPortWatch } from './port-watch.ts';

afterEach(() => {
    jest.useRealTimers();
});

test('a server without a page that logs every request is not asked forever', async () => {
    jest.useFakeTimers();
    let looks = 0;
    const watch = createPortWatch(() => {
        looks += 1;
        return Promise.resolve('waiting');
    });
    const afterMinutes = async (minutes: number) => {
        for (let second = 0; second < minutes * 60; second += 1) {
            jest.advanceTimersByTime(1000);
            await settledLook();
            watch.hear('GET http://localhost:4000/ 200\n');
        }
        return looks;
    };
    const whileStarting = await afterMinutes(4);

    expect(whileStarting).toBeGreaterThan(30);
    expect(await afterMinutes(10)).toBe(whileStarting);
    watch.stop();
});

async function settledLook() {
    for (let turn = 0; turn < 10; turn += 1) {
        await Promise.resolve();
    }
}
