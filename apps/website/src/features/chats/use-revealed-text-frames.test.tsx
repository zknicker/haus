import { expect, test } from 'bun:test';
import * as React from 'react';
import { installFrameClock } from '../../test-support/frame-clock.ts';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { mountCallHook } from '../../test-support/trpc-call-harness.tsx';
import { useRevealedText } from './use-revealed-text.ts';

installRealtimeTestDom();

const clock = installFrameClock();

test('a reply grows in place, keeps what is shown when edited, and starts over for a new reply', async () => {
    const { harness, hook, mounted } = await mountCallHook(() => {
        const [reply, setReply] = React.useState({ key: 'one', text: 'Checking the build' });
        const shown = useRevealedText(reply.text, { enabled: true, revealKey: reply.key });
        return { setReply, shown };
    });
    const playFrame = () => harness.act(async () => clock.play(50));
    const playToEnd = async () => {
        while (clock.pending()) {
            await playFrame();
        }
    };

    expect(hook().shown).toBe('');
    await playFrame();
    const partial = hook().shown;
    expect(partial.length).toBeGreaterThan(0);
    expect('Checking the build').toStartWith(partial);

    await harness.act(async () => hook().setReply({ key: 'one', text: 'Checking the build now' }));
    expect(hook().shown).toBe(partial);
    await playToEnd();
    expect(hook().shown).toBe('Checking the build now');

    await harness.act(async () => hook().setReply({ key: 'one', text: 'Checking the tests' }));
    expect(hook().shown).toBe('Checking the ');
    await playToEnd();

    await harness.act(async () => hook().setReply({ key: 'two', text: 'Checking the tests' }));
    expect(hook().shown).toBe('');
    await playToEnd();
    expect(hook().shown).toBe('Checking the tests');
    await mounted.unmount();
});
