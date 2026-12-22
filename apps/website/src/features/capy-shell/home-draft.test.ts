import { afterEach, expect, test } from 'bun:test';
import {
    addChatDraftAttachments,
    readChatDraft,
    resetChatDraftsForTest,
    updateChatDraftContent,
} from '../servers/chat/chat-draft-store.ts';
import {
    homeDraftKey,
    homeRequestId,
    settleHomeDraft,
    uploadHomeAttachment,
} from './home-draft.ts';

const draftKey = homeDraftKey('srv_haus');

afterEach(() => {
    resetChatDraftsForTest();
});

test('a started Task clears the Home draft, and the next one gets its own request id', () => {
    const sent = writeDraft('Fix the export');
    const requestId = homeRequestId(draftKey);
    expect(homeRequestId(draftKey)).toBe(requestId);
    settleHomeDraft(draftKey, sent);
    expect(readChatDraft(draftKey)).toMatchObject({ attachments: [], content: '' });
    expect(homeRequestId(draftKey)).not.toBe(requestId);
});

test('a draft changed while its Task was starting stays', () => {
    const sent = writeDraft('Fix the export');
    updateChatDraftContent(draftKey, 'Fix the export and the import');
    settleHomeDraft(draftKey, sent);
    expect(readChatDraft(draftKey).content).toBe('Fix the export and the import');
});

test('trying a start again reuses each upload to that Project', async () => {
    const { attachments } = writeDraft('Match this');
    const [attachment] = attachments;
    if (!attachment) {
        throw new Error('The draft holds no attachment.');
    }
    const uploads: string[] = [];
    const upload = async ({ nonce }: { nonce: string }) => {
        uploads.push(nonce);
        return { id: `att_${uploads.length}` };
    };
    expect(await uploadHomeAttachment('cht_eng', attachment, upload)).toBe('att_1');
    expect(await uploadHomeAttachment('cht_eng', attachment, upload)).toBe('att_1');
    expect(await uploadHomeAttachment('cht_ops', attachment, upload)).toBe('att_2');
    expect(new Set(uploads).size).toBe(2);
});

function writeDraft(text: string) {
    updateChatDraftContent(draftKey, text);
    addChatDraftAttachments(draftKey, [new File(['png'], 'mock.png', { type: 'image/png' })]);
    const { attachments } = readChatDraft(draftKey);
    return { attachments, projectChatId: 'cht_eng', text };
}
