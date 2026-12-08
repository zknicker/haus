import { noTestSleep } from './no-test-sleep.mjs';
import { testRule } from './rule-tester.mjs';

const sleep = (call) => ({ data: { call }, messageId: 'sleep' });
const wrapper = (call) => ({ data: { call }, messageId: 'wrapper' });
const timerPromise = sleep('a promise that resolves from setTimeout');

testRule('no-test-sleep', noTestSleep, {
    valid: [
        "test('a', async () => { await server.ready(); });",
        "test('a', async () => { await new Promise((resolve) => emitter.once('done', resolve)); });",
        [
            "test('a', async () => {",
            '    await new Promise((resolve, reject) => {',
            "        setTimeout(() => reject(new Error('late')), 5000);",
            "        emitter.once('done', resolve);",
            '    });',
            '});',
        ].join('\n'),
        "test('a', async () => { await page.getByRole('button').click(); });",
        "import { setImmediate as nextTurn } from 'node:timers/promises';\ntest('a', async () => { await nextTurn(); });",
        "import { setTimeout } from 'node:timers';\ntest('a', () => { setTimeout(run, 10); });",
        "async function restart() { await stop(); await Bun.write(path, ''); }\ntest('a', async () => { await restart(); });",
        [
            'vi.useFakeTimers();',
            "test('a', async () => {",
            '    const done = new Promise((resolve) => setTimeout(resolve, 1000));',
            '    vi.advanceTimersByTime(1000);',
            '    await done;',
            '});',
        ].join('\n'),
    ],
    invalid: [
        {
            code: "test('a', async () => { await Bun.sleep(50); });",
            errors: [sleep('Bun.sleep()')],
        },
        {
            code: "test('a', () => { Bun.sleepSync(50); });",
            errors: [sleep('Bun.sleepSync()')],
        },
        {
            code: "test('a', () => Bun.sleep(50));",
            errors: [sleep('Bun.sleep()')],
        },
        {
            code: "test('a', async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });",
            errors: [timerPromise],
        },
        {
            code: "test('a', async () => { await new Promise((r) => { setTimeout(() => r('late'), 50); }); });",
            errors: [timerPromise],
        },
        {
            code: "test('a', async () => { await new Promise((r) => globalThis.setTimeout(() => { r(); }, 5)); });",
            errors: [timerPromise],
        },
        {
            code: "import { setTimeout as delay } from 'node:timers/promises';\ntest('a', async () => { await delay(50); });",
            errors: [sleep('delay() from timers/promises')],
        },
        {
            code: "test('a', async () => { await scheduler.wait(50); });",
            errors: [sleep('scheduler.wait()')],
        },
        {
            code: "test('a', async ({ page }) => { await page.waitForTimeout(500); });",
            errors: [sleep('waitForTimeout()')],
        },
        {
            code: 'export async function settle(page) { await page.waitForTimeout(500); }',
            errors: [sleep('waitForTimeout()')],
        },
        {
            code: [
                'const tick = () => new Promise((resolve) => setTimeout(resolve, 0));',
                "test('a', async () => { await tick(); await tick(); });",
            ].join('\n'),
            errors: [timerPromise, wrapper('tick'), wrapper('tick')],
        },
        {
            code: [
                "test('a', async () => { await sleep(50); });",
                'async function sleep(ms) { await new Promise((resolve) => setTimeout(resolve, ms)); }',
            ].join('\n'),
            errors: [wrapper('sleep'), timerPromise],
        },
        {
            code: [
                'async function waitUntil(check) { while (!check()) { await Bun.sleep(10); } }',
                "test('a', async () => { await waitUntil(() => ready); });",
            ].join('\n'),
            errors: [sleep('Bun.sleep()')],
        },
        {
            code: "test('a', async () => { await Promise.all(ids.map(async () => { await Bun.sleep(10); })); });",
            errors: [sleep('Bun.sleep()')],
        },
        {
            code: "vi.useFakeTimers();\ntest('a', async () => { await Bun.sleep(10); });",
            errors: [sleep('Bun.sleep()')],
        },
    ],
});
