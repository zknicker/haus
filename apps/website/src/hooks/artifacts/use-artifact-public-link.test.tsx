import { expect, test } from 'bun:test';
import type { ArtifactPublicLink } from '@haus/api';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { mountCallHook } from '../../test-support/trpc-call-harness.tsx';
import {
    useArtifactPublicLink,
    useArtifactPublicLinkMutations,
} from './use-artifact-public-link.ts';

installRealtimeTestDom();

const serverId = 'srv_one';
const artifactId = 'art_design';
const link: ArtifactPublicLink = {
    can_disable: true,
    created_at: '2026-10-15T00:00:00.000Z',
    creator: { type: 'user', user_id: 'usr_ada' },
    url: 'https://haus.test/f/abcdefghijklmnopqrstuvwxyz012345',
};
const responses: Record<string, unknown> = {
    'artifact.publicLink': { artifact_id: artifactId, link: null },
    'artifact.share': { artifact_id: artifactId, link },
    'artifact.unshare': { artifact_id: artifactId, link: null },
};

test('enable shows the link at once and disable clears it, with no extra reads', async () => {
    const { harness, hook, mounted } = await mountCallHook(
        () => ({
            actions: useArtifactPublicLinkMutations(serverId),
            link: useArtifactPublicLink(serverId, artifactId),
        }),
        (call) => responses[call.path]
    );
    expect(hook().link).toBeNull();
    let url = '';
    await harness.act(async () => {
        url = await hook().actions.enable(artifactId);
    });
    expect(url).toBe(link.url);
    expect(hook().link).toEqual(link);
    await harness.act(() => hook().actions.disable(artifactId));
    expect(hook().link).toBeNull();
    expect(harness.calls.map((call) => call.path)).toEqual([
        'artifact.publicLink',
        'artifact.share',
        'artifact.unshare',
    ]);
    await mounted.unmount();
});
