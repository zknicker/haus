import { expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TaskWorkspaceAnswer } from '@haus/api';
import {
    attachmentWorkspaces,
    closeAttachmentWorkspaces,
    handleTaskWorkspaceRequest,
} from './attachment-workspaces.ts';

test('an answer the contract refuses still gets a reply', async () => {
    const tooLong: TaskWorkspaceAnswer = { kind: 'output', text: 'x'.repeat(200_001) };

    expect(await replyOf({ answer: () => Promise.resolve(tooLong) })).toEqual({
        answer: {
            error: 'Haus Computer could not read this workspace. Its log says why.',
            kind: 'failed',
        },
        requestId: 'req_1',
        type: 'task-workspace-result',
    });
});

test('a request that arrives after the attachment closed starts nothing', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-attachment-'));
    const attach = () => attachmentWorkspaces({ dataRoot, send: () => true, serverId: 'srv_shut' });
    try {
        attach();
        await closeAttachmentWorkspaces('srv_shut');

        expect(await replyOf(attach())).toMatchObject({
            answer: {
                error: 'Haus Computer is stopping. Try again in a moment.',
                kind: 'failed',
            },
        });
    } finally {
        await rm(dataRoot, { force: true, recursive: true });
    }
});

async function replyOf(workspaces: Parameters<typeof handleTaskWorkspaceRequest>[1]['workspaces']) {
    const reply = Promise.withResolvers<unknown>();
    const handled = handleTaskWorkspaceRequest(
        {
            operation: { agentId: 'agt_alpha', kind: 'output', runId: 'wrun_1' },
            requestId: 'req_1',
            type: 'task-workspace-request',
        },
        {
            send: (frame) => {
                reply.resolve(frame);
                return true;
            },
            track: (work) => work.finally(() => reply.resolve('no reply')),
            workspaces,
        }
    );
    expect(handled).toBe(true);
    return await reply.promise;
}
