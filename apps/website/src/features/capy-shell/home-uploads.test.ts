import { expect, test } from 'bun:test';
import { createComposerAttachment } from '../servers/chat/chat-draft-attachments.ts';
import { forgetHomeUploads, markHomeUploadsTaken, uploadHomeAttachment } from './home-uploads.ts';

test('a file is uploaded once to each Project, even while its upload is still running', async () => {
    const { ask, nonces, upload } = attach();
    const first = uploadHomeAttachment(ask, ask.attachments[0], upload);
    const second = uploadHomeAttachment(ask, ask.attachments[0], upload);
    expect(await Promise.all([first, second])).toEqual(['att_1', 'att_1']);
    const elsewhere = { ...ask, projectChatId: 'cht_ops' };
    expect(await uploadHomeAttachment(elsewhere, ask.attachments[0], upload)).toBe('att_2');
    expect(new Set(nonces).size).toBe(2);
});

test('a failed upload is tried again', async () => {
    const { ask, upload } = attach();
    const [attachment] = ask.attachments;
    await expect(
        uploadHomeAttachment(ask, attachment, () => Promise.reject(new Error('Offline.')))
    ).rejects.toThrow('Offline.');
    expect(await uploadHomeAttachment(ask, attachment, upload)).toBe('att_1');
});

test('an upload an unanswered start may have used serves only that same start', async () => {
    const { ask, nonces, upload } = attach();
    const [attachment] = ask.attachments;
    await uploadHomeAttachment(ask, attachment, upload);
    markHomeUploadsTaken(ask);
    expect(await uploadHomeAttachment(ask, attachment, upload)).toBe('att_1');
    const changed = { ...ask, requestId: 'req_2' };
    expect(await uploadHomeAttachment(changed, attachment, upload)).toBe('att_2');
    expect(new Set(nonces).size).toBe(2);
    forgetHomeUploads(changed);
});

function attach() {
    const attachment = createComposerAttachment(new File(['png'], 'mock.png'));
    const nonces: string[] = [];
    const upload = async ({ nonce }: { nonce: string }) => {
        nonces.push(nonce);
        return { id: `att_${nonces.length}` };
    };
    const ask = {
        attachments: [attachment] as const,
        projectChatId: 'cht_eng',
        requestId: 'req_1',
    };
    return { ask, nonces, upload };
}
