import { expect, test } from 'bun:test';
import * as React from 'react';
import { installRealtimeTestDom } from '../test-support/realtime-stream-harness.tsx';
import { mountCallHook } from '../test-support/trpc-call-harness.tsx';
import { useKeyedState } from './use-keyed-state.ts';

installRealtimeTestDom();

test('a value set for one key is gone on the next, and again on the way back', async () => {
    const committed: string[] = [];
    const { harness, hook, mounted } = await mountCallHook(() => {
        const [key, setKey] = React.useState('first');
        const [zoom, setZoom] = useKeyedState(key, 'fit');
        React.useLayoutEffect(() => {
            committed.push(`${key} ${zoom}`);
        });
        return { setKey, setZoom };
    });

    await harness.act(async () => hook().setZoom('200%'));
    await harness.act(async () => hook().setKey('second'));
    await harness.act(async () => hook().setKey('first'));

    expect(committed).toEqual(['first fit', 'first 200%', 'second fit', 'first fit']);
    await mounted.unmount();
});

test('a timer the previous key left behind cannot set the next one', async () => {
    const { harness, hook, mounted } = await mountCallHook(() => {
        const [key, setKey] = React.useState('first');
        const [zoom, setZoom] = useKeyedState(key, 'fit');
        const lateTimer = React.useRef<(() => void) | null>(null);
        React.useLayoutEffect(() => lateTimer.current?.(), [key]);
        return { lateTimer, setKey, setZoom, zoom };
    });

    const { setZoom } = hook();
    hook().lateTimer.current = () => setZoom('200%');
    await harness.act(async () => hook().setKey('second'));

    expect(hook().zoom).toBe('fit');
    await mounted.unmount();
});
