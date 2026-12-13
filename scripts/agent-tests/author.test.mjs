import { describe, expect, test } from 'bun:test';
import path from 'node:path';
import { agentWorkspacePath, computerAttachmentPath } from './author.mjs';

describe('agentWorkspacePath', () => {
    test('resolves under the dev Computer data root, beside the attachment', () => {
        const options = { repositoryRoot: '/repo', serverId: 'srv_1' };
        const workspace = agentWorkspacePath({ ...options, agentId: 'agt_1' });
        const attachment = computerAttachmentPath(options);
        expect(workspace).toBe(path.join(path.dirname(attachment), 'agents', 'agt_1', 'workspace'));
    });
});
