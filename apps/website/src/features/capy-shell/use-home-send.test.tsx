import { afterEach, expect, test } from 'bun:test';
import type { TaskStartInput } from '@haus/api';
import * as React from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { installKeptChatViewTestDom } from '../../test-support/kept-chat-views-harness.tsx';
import { createCallHarness, type RecordedCall } from '../../test-support/trpc-call-harness.tsx';
import {
    readChatDraft,
    forgetChatDrafts,
    updateChatDraftContent,
} from '../servers/chat/chat-draft-store.ts';
import { homeDraftKey } from './home-draft.ts';
import { useHomeSend } from './use-home-send.ts';

installKeptChatViewTestDom();

const draftKey = homeDraftKey('srv_haus');
const started = { task: { id: 'tsk_1', serverId: 'srv_haus', shortId: 'k3mq7xta' } };
const lostResponse = () => {
    throw new Error('Failed to fetch');
};

afterEach(() => {
    forgetChatDrafts();
});

test('after a lost response the same prompt is the same request, and a new one is not', async () => {
    const home = createHome([lostResponse, lostResponse, () => started]);
    const view = await home.open();
    await view.send('Fix the export');
    expect(view.current().error).toBe("Couldn't start the task. Try again.");
    await view.send('Fix the export');
    await view.send('Speed up the import');
    const [first, again, changed] = home.starts();
    expect(again?.requestId).toBe(first?.requestId);
    expect(changed).toMatchObject({ prompt: 'Speed up the import' });
    expect(changed?.requestId).not.toBe(first?.requestId);
    expect(readChatDraft(draftKey).content).toBe('');
    await view.close();
});

test('changing only the Project, repo or model is a new request too', async () => {
    const home = createHome([lostResponse]);
    const view = await home.open();
    await view.send('Fix the export');
    await view.send('Fix the export', { projectChatId: 'cht_ops' });
    await view.send('Fix the export', { repo: { name: 'haus/web', ref: null } });
    await view.send('Fix the export', { model: 'gpt-5.6-sol' });
    expect(new Set(home.starts().map((start) => start.requestId)).size).toBe(4);
    await view.close();
});

test('a send still running when you come back to Home keeps the next one waiting', async () => {
    let answer: (value: unknown) => void = () => undefined;
    const home = createHome([() => new Promise((resolve) => (answer = resolve))]);
    const left = await home.open();
    await left.send('Fix the export');
    await left.close();

    const back = await home.open();
    expect(back.current().isPending).toBe(true);
    await back.send('Fix the export');
    expect(home.starts()).toHaveLength(1);

    await home.act(async () => answer(started));
    expect(back.current().isPending).toBe(false);
    expect(readChatDraft(draftKey).content).toBe('');
    await back.close();
});

test('a started Task opens', async () => {
    const home = createHome([() => started]);
    const view = await home.open();
    await view.send('Fix the export');
    expect(view.current().pathname).toBe('/s/haus/tasks/k3mq7xta');
    await view.close();
});

function createHome(answers: (() => unknown)[]) {
    const harness = createCallHarness((call) =>
        call.path === 'task.start' ? (answers.shift() ?? lostResponse)() : null
    );
    async function open() {
        const box: { current: (ReturnType<typeof useHomeSend> & { pathname: string }) | null } = {
            current: null,
        };
        function Probe() {
            const { pathname } = useLocation();
            box.current = { ...useHomeSend({ draftKey, slug: 'haus' }), pathname };
            return null;
        }
        const mounted = await harness.mount(
            <MemoryRouter initialEntries={['/s/haus']}>
                <Probe />
            </MemoryRouter>
        );
        const current = () => {
            if (!box.current) {
                throw new Error('Home did not mount.');
            }
            return box.current;
        };
        return {
            close: mounted.unmount,
            current,
            send: async (
                text: string,
                changes: Partial<Parameters<ReturnType<typeof useHomeSend>['send']>[0]> = {}
            ) => {
                updateChatDraftContent(draftKey, text);
                await harness.act(async () => {
                    current().send({ ...ask, ...changes, text });
                    await new Promise((resolve) => setTimeout(resolve, 0));
                });
            },
        };
    }
    return {
        act: React.act,
        open,
        starts: () =>
            harness.calls
                .filter((call: RecordedCall) => call.path === 'task.start')
                .map((call) => call.input as TaskStartInput),
    };
}

const ask = {
    attachments: [],
    captainId: null,
    computerId: 'cmp_mini',
    model: 'claude-opus-5-5',
    projectChatId: 'cht_eng',
    reasoningEffort: null,
    repo: null,
    serverId: 'srv_haus',
};
