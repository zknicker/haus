import { expect, test } from 'bun:test';
import * as React from 'react';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { mountCallHook } from '../../test-support/trpc-call-harness.tsx';
import { useWorkingLogOpen } from './use-working-log-open.ts';

installRealtimeTestDom();

const quietGroup = {
    groupMode: true,
    hasPendingPrompt: false,
    isActive: true,
    thinkingOnly: false,
};

test('a closed group opens in the same paint as a question, and stays as the person left it after', async () => {
    const painted: string[] = [];
    const { harness, hook, mounted } = await mountCallHook(() => {
        const [situation, setSituation] = React.useState(quietGroup);
        const [open, setOpen] = useWorkingLogOpen(situation, () => false);
        React.useLayoutEffect(() => {
            painted.push(`${situation.hasPendingPrompt ? 'asked' : 'quiet'} ${open}`);
        });
        return { setOpen, setSituation };
    });

    await harness.act(async () => hook().setSituation({ ...quietGroup, hasPendingPrompt: true }));
    await harness.act(async () => hook().setOpen(false));
    await harness.act(async () => hook().setSituation(quietGroup));

    expect(painted).toEqual(['quiet false', 'asked true', 'asked false', 'quiet false']);
    await mounted.unmount();
});
