import { expect, test } from 'bun:test';
import type { LiveActivity } from '@haus/api';
import { encodeInput } from 'screen-relay/protocol';
import { operationSession } from '../invocations/operation-session.test-support.ts';
import { inlinePayloads, textResult } from '../invocations/operation.ts';
import { browserInput } from './browser.ts';
import { ScreenControl } from './control.ts';
import { relayEvents } from './desktop.ts';

function fixture() {
    const activity: LiveActivity[] = [];
    const control = new ScreenControl();
    const controller = new AbortController();
    const context = {
        ...operationSession(),
        agentId: 'agent',
        invocationId: 'one',
        cwd: '/workspace',
        env: {},
        payloads: inlinePayloads,
        signal: controller.signal,
        timeoutMs: 600000,
        logPath: '/workspace/one.log',
    };
    const send = (event: LiveActivity) => {
        activity.push(event);
        return true;
    };
    const execute = async () => textResult('completed', 'ran');
    const browser = control.wrap('browser', 'server', send, execute);
    const desktop = control.wrap('desktop', 'other', send, execute);
    const handoff = () => browser({ kind: 'browser', args: ['handoff'] }, context);
    const snapshot = () =>
        desktop({ kind: 'desktop', args: ['snapshot'] }, { ...context, agentId: 'other' });
    const readPage = () => browser({ kind: 'browser', args: ['snapshot'] }, context);
    return { activity, control, controller, context, handoff, snapshot, readPage };
}
test('a handoff joins an early takeover and waits for the person to return control', async () => {
    const { activity, control, handoff, readPage } = fixture();
    expect(control.take('live', 'server', 'agent')).toBe(true);
    const result = handoff();
    expect(activity.map((e) => e.phase)).toEqual(['request']);
    expect((await readPage()).outcome).toBe('failed');
    expect((await handoff()).outcome).toBe('failed');
    control.release('live', 'return');
    expect((await result).outcome).toBe('completed');
    expect((await readPage()).outcome).toBe('completed');
});

test('an early takeover belongs to one Agent on one Server', async () => {
    const { control, handoff, activity } = fixture();
    expect(control.take('live', 'server', 'someone-else')).toBe(true);
    expect((await handoff()).outcome).toBe('failed');
    control.release('live', 'return');
    expect(control.take('other', 'elsewhere', 'agent')).toBe(true);
    expect((await handoff()).outcome).toBe('failed');
    expect(activity).toEqual([]);
});

test('only the matching session can complete a request and unblock the Computer', async () => {
    const { activity, control, handoff, snapshot } = fixture();
    const result = handoff();
    expect(activity.map((e) => e.phase)).toEqual(['request']);
    expect(control.take('x', 'other', 'agent')).toBe(false);
    expect(control.take('x', 'server', 'other')).toBe(false);
    expect(control.take('owner', 'server', 'agent')).toBe(true);
    control.release('x', 'return');
    expect(control.owns('owner')).toBe(true);
    expect((await snapshot()).outcome).toBe('failed');
    control.release('owner', 'switch');
    expect(control.take('second', 'server', 'agent')).toBe(true);
    control.release('second', 'return');
    expect((await result).outcome).toBe('completed');
    expect((await snapshot()).outcome).toBe('completed');
    expect(activity.map((e) => e.phase)).toEqual(['request', 'idle', 'work', 'idle']);
});
test('a cancelled invitation and a lost controller never imply that sign-in succeeded', async () => {
    const { control, controller, handoff, snapshot } = fixture();
    const first = handoff();
    expect(control.take('a', 'server', 'agent')).toBe(true);
    control.release('a', 'disconnect');
    expect((await first).outcome).toBe('failed');
    const second = handoff();
    controller.abort();
    expect((await second).outcome).toBe('failed');
    const busy = snapshot();
    expect(control.take('b', 'server', 'agent')).toBe(false);
    await busy;
    expect(control.take('b', 'server', 'agent')).toBe(true);
});
test('the same click maps to viewport pixels in Chrome and normalized coordinates on Mac', () => {
    const click = { kind: 'pointer', phase: 'down', button: 0, buttons: 1, x: 0.25, y: 1 } as const;
    const sent: unknown[] = [];
    browserInput(click, 800, 600, (method, params) => sent.push({ method, params }));
    expect(sent).toMatchObject([
        {
            method: 'Input.dispatchMouseEvent',
            params: { type: 'mousePressed', x: 200, y: 599, button: 'left' },
        },
    ]);
    expect(relayEvents(click)).toEqual([
        { type: 'buttonDown', button: 1, buttons: 1, x: 0.25, y: 1 },
    ]);
    for (const event of [
        ...relayEvents(click),
        ...relayEvents({ kind: 'text', text: 'é🙂' }),
        ...relayEvents({ kind: 'release' }),
    ]) {
        expect(encodeInput(event, 1, 0).length).toBeGreaterThan(0);
    }
});
