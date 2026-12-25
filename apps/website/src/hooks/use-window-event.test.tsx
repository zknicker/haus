import { expect, test } from 'bun:test';
import * as React from 'react';
import { installRealtimeTestDom } from '../test-support/realtime-stream-harness.tsx';
import { mountCallHook } from '../test-support/trpc-call-harness.tsx';
import { useWindowEvent } from './use-window-event.ts';

installRealtimeTestDom();

test('the listener sees the last render, and stops when off or unmounted', async () => {
    const heard: string[] = [];
    const { harness, hook, mounted } = await mountCallHook(() => {
        const [page, setPage] = React.useState('one');
        const [enabled, setEnabled] = React.useState(true);
        useWindowEvent('focus', () => heard.push(page), enabled);
        return { setEnabled, setPage };
    });
    const focus = () => window.dispatchEvent(new Event('focus'));

    focus();
    await harness.act(async () => hook().setPage('two'));
    focus();
    await harness.act(async () => hook().setEnabled(false));
    focus();
    await harness.act(async () => hook().setEnabled(true));
    focus();
    await mounted.unmount();
    focus();

    expect(heard).toEqual(['one', 'two', 'two']);
});
