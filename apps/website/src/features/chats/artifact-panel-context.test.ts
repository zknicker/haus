import { expect, test } from 'bun:test';
import { routeArtifactOpen } from './artifact-panel-context.tsx';
import type { HausResourceTarget } from './haus-resource-link.ts';

test('desktop opens an Agent artifact as a tab, says an unbound one is unavailable; the website uses the panel', () => {
    const bound: HausResourceTarget = { agentId: 'agent-1', kind: 'workspaceFile', path: 'a.html' };
    const unbound: HausResourceTarget = { kind: 'workspaceFile', path: 'a.html' };
    const opened: unknown[] = [];
    const onOpen = (target: HausResourceTarget) => opened.push(['panel', target]);
    const openArtifactTab = (target: HausResourceTarget, title?: string) =>
        opened.push(['tab', target, title]);

    routeArtifactOpen(bound, 'Report', { onOpen, openArtifactTab });
    routeArtifactOpen(unbound, undefined, {
        onOpen,
        onUnavailable: () => opened.push(['unavailable']),
        openArtifactTab,
    });
    routeArtifactOpen(bound, 'Report', { onOpen, openArtifactTab: undefined });

    expect(opened).toEqual([['tab', bound, 'Report'], ['unavailable'], ['panel', bound]]);
});
