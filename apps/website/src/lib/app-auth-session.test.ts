import { describe, expect, test } from 'bun:test';
import type { AppSession } from '@haus/api/app-session';
import {
    readArtifactTextDraft,
    writeArtifactTextDraft,
} from '../features/artifacts/artifact-text-drafts.ts';
import {
    readChatDraft,
    updateChatDraftContent,
} from '../features/servers/chat/chat-draft-store.ts';
import { commitFieldDraft, readFieldDraft, writeFieldDraft } from '../hooks/field-drafts.ts';
import { readPaneEditorDraft, writePaneEditorDraft } from '../hooks/pane/pane-editor-drafts.ts';
import { hasTypedText } from '../hooks/typed-text.ts';
import {
    appSessionRefreshLeadMs,
    createAppAuthStore,
    createDevSignOutPreference,
    isLoopbackHost,
    nextSessionRefreshDelay,
    unreachableRefreshMs,
} from './app-auth-session.ts';

const now = Date.parse('2026-10-31T12:00:00.000Z');

function session(userId: string, token: string, expiresAt = new Date(now + 60_000).toISOString()) {
    return {
        accessToken: token,
        expiresAt,
        issuedAt: new Date(now).toISOString(),
        sessionId: `sid_${userId}`,
        user: {
            avatarId: null,
            displayName: userId,
            email: `${userId}@haus.test`,
            id: userId,
        },
    } satisfies AppSession;
}

describe('App auth session timing', () => {
    test('refreshes 25 seconds before the short access session expires', () => {
        const ready = { kind: 'ready', session: session('usr_a', 'access-a') } as const;
        expect(appSessionRefreshLeadMs).toBe(25_000);
        expect(nextSessionRefreshDelay(ready, 0, now)).toBe(35_000);
        expect(nextSessionRefreshDelay(ready, 0, now + 40_000)).toBe(0);
    });

    test('keeps asking while the Server cannot be reached, and never while signed out', () => {
        const ready = { kind: 'ready', session: session('usr_a', 'access-a') } as const;
        const failed = { kind: 'failed', message: 'Unreachable', session: null } as const;
        expect(nextSessionRefreshDelay(ready, 1, now + 600_000)).toBe(unreachableRefreshMs);
        expect(nextSessionRefreshDelay(failed, 1, now)).toBe(unreachableRefreshMs);
        expect(nextSessionRefreshDelay({ kind: 'signed-out', session: null }, 0, now)).toBeNull();
    });

    test('recognizes only loopback development hosts', () => {
        expect(isLoopbackHost('localhost')).toBe(true);
        expect(isLoopbackHost('127.0.0.1')).toBe(true);
        expect(isLoopbackHost('[::1]')).toBe(true);
        expect(isLoopbackHost('haus.chat')).toBe(false);
        expect(isLoopbackHost('127.0.0.2')).toBe(false);
    });
});

describe('development sign-out preference', () => {
    test('keeps explicit sign-out across reload until sign-in clears it', () => {
        const values = new Map<string, string>();
        const getStorage = () => ({
            getItem: (key: string) => values.get(key) ?? null,
            removeItem: (key: string) => values.delete(key),
            setItem: (key: string, value: string) => values.set(key, value),
        });
        const firstPage = createDevSignOutPreference(getStorage);

        firstPage.setSignedOut(true);

        const reloadedPage = createDevSignOutPreference(getStorage);
        expect(reloadedPage.isSignedOut()).toBe(true);
        reloadedPage.setSignedOut(false);
        expect(firstPage.isSignedOut()).toBe(false);
        expect(reloadedPage.isSignedOut()).toBe(false);
    });

    test('keeps explicit sign-out for this page when storage is unavailable', () => {
        const preference = createDevSignOutPreference(() => {
            throw new Error('Storage is unavailable.');
        });

        preference.setSignedOut(true);

        expect(preference.isSignedOut()).toBe(true);
    });
});

describe('App auth session store', () => {
    test('ignores a session read that finishes after logout', () => {
        const store = createAppAuthStore();
        const request = store.beginRequest();

        store.clear();

        expect(store.set({ kind: 'ready', session: session('usr_a', 'late') }, request)).toBe(
            false
        );
        expect(store.current()).toEqual({ kind: 'signed-out', session: null });
    });

    test('keeps same-user refreshes in one cache identity', () => {
        const store = createAppAuthStore();
        store.set({ kind: 'ready', session: session('usr_a', 'access-a') });
        const generation = store.getGeneration();
        const request = store.beginRequest();

        expect(store.set({ kind: 'ready', session: session('usr_a', 'access-b') }, request)).toBe(
            true
        );
        expect(store.getGeneration()).toBe(generation);
        expect(store.getAccessToken()).toBe('access-b');
    });

    test('a pending old-account refresh cannot replace a switched account', () => {
        const store = createAppAuthStore();
        store.set({ kind: 'ready', session: session('usr_a', 'access-a') });
        const staleRequest = store.beginRequest();
        store.invalidatePending();
        const switchRequest = store.beginRequest();

        store.set({ kind: 'ready', session: session('usr_b', 'access-b') }, switchRequest);

        expect(store.set({ kind: 'ready', session: session('usr_a', 'late') }, staleRequest)).toBe(
            false
        );
        expect(store.getSession()?.user.id).toBe('usr_b');
    });
});

describe('text typed before the account changes', () => {
    test('waits for the same person and is gone for anyone else', () => {
        const store = createAppAuthStore();
        store.set({ kind: 'ready', session: session('usr_a', 'access-a') });
        const file = { baseRevisionId: 'rev_1', path: 'notes.md', serverId: 'srv_1' };
        writeFieldDraft('issue:iss_1:comment', { text: 'Only for me' });
        updateChatDraftContent('chat:cht_1', 'Only for me');
        writeArtifactTextDraft(file, { refusal: null, text: 'Only for me' });
        writePaneEditorDraft('pane:1', 'Only for me', {
            content: '',
            document: null,
            revision: 'rev_1',
        });

        store.set({ kind: 'ready', session: session('usr_a', 'access-b') });
        store.clear();
        store.set({ kind: 'ready', session: session('usr_a', 'access-c') });
        expect(readFieldDraft('issue:iss_1:comment')?.text).toBe('Only for me');
        expect(readChatDraft('chat:cht_1').content).toBe('Only for me');
        expect(readArtifactTextDraft(file)?.text).toBe('Only for me');
        expect(readPaneEditorDraft('pane:1')?.content).toBe('Only for me');

        store.clear();
        store.set({ kind: 'ready', session: session('usr_b', 'access-d') });
        expect(hasTypedText()).toBe(false);
    });

    test('is not brought back by a save refused after the change', async () => {
        const store = createAppAuthStore();
        const save = Promise.withResolvers<void>();
        store.set({ kind: 'ready', session: session('usr_a', 'access-a') });
        const saving = commitFieldDraft('chat:cht_1:name', 'Taken', () => save.promise);

        store.set({ kind: 'ready', session: session('usr_b', 'access-b') });
        save.reject(new Error('That name is taken.'));
        await saving;
        expect(readFieldDraft('chat:cht_1:name')).toBeUndefined();
    });
});
