import { afterAll, afterEach, beforeAll, expect, test } from 'bun:test';
import * as React from 'react';
import { Outlet, Route, Routes } from 'react-router-dom';
import { installKeptChatViewTestDom } from '../../test-support/kept-chat-views-harness.tsx';
import {
    createTranscriptHarness,
    installTranscriptBrowserStubs,
} from '../../test-support/transcript-render-harness.tsx';
import {
    resetChatDraftsForTest,
    updateChatDraftContent,
} from '../servers/chat/chat-draft-store.ts';
import { HomeComposer } from './home-composer.tsx';
import { homeDraftKey } from './home-draft.ts';

installKeptChatViewTestDom();
let restoreStubs: () => void;
const scope = globalThis as Record<string, unknown>;
const observers = ['MutationObserver', 'ResizeObserver'] as const;
const savedObservers = observers.map((name) => scope[name]);
beforeAll(() => {
    restoreStubs = installTranscriptBrowserStubs();
    for (const name of observers) {
        scope[name] = class {
            disconnect() {}
            observe() {}
            unobserve() {}
        };
    }
});
afterEach(() => {
    resetChatDraftsForTest();
});
afterAll(() => {
    restoreStubs();
    observers.forEach((name, index) => {
        scope[name] = savedObservers[index];
    });
});

test('a draft comes back in the Project it was written for, and an empty Home in the latest', async () => {
    const written = await openHome('cht_ops');
    expect(written.container.textContent).toStartWith('cht_ops');
    await write('Rotate the keys');
    await written.unmount();

    const back = await openHome('cht_eng');
    expect(back.container.textContent).toStartWith('cht_ops');
    await write('');
    await back.unmount();

    const empty = await openHome('cht_eng');
    expect(empty.container.textContent).toStartWith('cht_eng');
    await empty.unmount();
});

async function write(text: string) {
    await React.act(async () => updateChatDraftContent(homeDraftKey('srv_render'), text));
}

async function openHome(initialProjectId: string) {
    const server = { id: 'srv_render', role: 'member', slug: 'render' };
    const composer = (
        <HomeComposer
            initialProjectId={initialProjectId}
            projects={['cht_eng', 'cht_ops'].map((id) => ({
                color: null,
                icon: null,
                id,
                name: id,
                participantAgentIds: [],
            }))}
            serverId="srv_render"
            slug="render"
        />
    );
    return await createTranscriptHarness().mount(
        <Routes>
            <Route element={<Outlet context={{ server }} />}>
                <Route element={composer} path="*" />
            </Route>
        </Routes>
    );
}
