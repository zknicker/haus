import { expect, test } from 'bun:test';
import { resolveWorkspaceAvailability } from './agent-content.tsx';

test('workspace browsing is restricted for members, waits on the roster, and degrades without a healthy Computer', () => {
    const healthy = [{ health: 'healthy' as const, id: 'cmp_1' }];
    const offline = [{ health: 'offline' as const, id: 'cmp_1' }];

    expect(
        [
            { computerId: 'cmp_1', computers: healthy, role: 'member' as const },
            { computerId: 'cmp_1', computers: undefined, role: 'admin' as const },
            { computerId: 'cmp_1', computers: healthy, role: 'admin' as const },
            { computerId: 'cmp_1', computers: offline, role: 'owner' as const },
            { computerId: 'cmp_missing', computers: healthy, role: 'owner' as const },
        ].map(resolveWorkspaceAvailability)
    ).toEqual(['restricted', 'loading', 'available', 'computer-offline', 'computer-offline']);
});
