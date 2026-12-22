import { afterEach, expect, test } from 'bun:test';
import {
    addChatDraftAttachments,
    readChatDraft,
    resetChatDraftsForTest,
    updateChatDraftContent,
} from '../servers/chat/chat-draft-store.ts';
import {
    homeDraftKey,
    homeDraftProject,
    keepHomeDraftProject,
    settleHomeDraft,
} from './home-draft.ts';

const draftKey = homeDraftKey('srv_haus');

afterEach(() => {
    resetChatDraftsForTest();
});

test('a started Task clears the Home draft', () => {
    settleHomeDraft(draftKey, writeDraft('Fix the export'));
    expect(readChatDraft(draftKey)).toMatchObject({ attachments: [], content: '' });
});

test('what was sent leaves the draft, and what was added since stays', () => {
    const sent = writeDraft('Fix the export');
    updateChatDraftContent(draftKey, 'Fix the export\nThen the import');
    addChatDraftAttachments(draftKey, [new File(['log'], 'import.log', { type: 'text/plain' })]);
    settleHomeDraft(draftKey, sent);
    const { attachments, content } = readChatDraft(draftKey);
    expect(content).toBe('Then the import');
    expect(attachments.map(({ file }) => file.name)).toEqual(['import.log']);
});

test('a prompt rewritten while its Task was starting stays whole, without the sent file', () => {
    const sent = writeDraft('Fix the export');
    updateChatDraftContent(draftKey, 'Speed up the import');
    settleHomeDraft(draftKey, sent);
    expect(readChatDraft(draftKey)).toMatchObject({
        attachments: [],
        content: 'Speed up the import',
    });
});

test('a draft remembers its Project until it is empty', () => {
    keepHomeDraftProject(draftKey, 'cht_ops');
    expect(homeDraftProject(draftKey)).toBeNull();
    const sent = writeDraft('Rotate the keys');
    expect(homeDraftProject(draftKey)).toBe('cht_ops');
    settleHomeDraft(draftKey, sent);
    expect(homeDraftProject(draftKey)).toBeNull();
});

function writeDraft(text: string) {
    updateChatDraftContent(draftKey, text);
    addChatDraftAttachments(draftKey, [new File(['png'], 'mock.png', { type: 'image/png' })]);
    const { attachments } = readChatDraft(draftKey);
    return { attachments, projectChatId: 'cht_eng', text };
}
