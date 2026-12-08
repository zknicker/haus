import { useParams } from 'react-router-dom';
import { useArtifact } from '../../hooks/artifacts/use-artifact.ts';
import { useBrowserViews } from '../../hooks/browser/browser-views-context.ts';
import type { TabLocation } from '../../hooks/desktop-tabs/desktop-tabs-model.ts';
import { useAgents } from '../../hooks/members/use-agents.ts';
import { useChats } from '../../hooks/servers/use-chats.ts';
import { useServer } from '../../hooks/servers/use-server.ts';
import { useTask } from '../../hooks/tasks/use-task.ts';
import {
    parseTabPage,
    resolveTabIdentity,
    type TabIdentity,
    type TabIdentityRecords,
    type TabPage,
} from './tab-identity.ts';

export function useTabIdentity(
    location: TabLocation,
    extras: Partial<Pick<TabIdentityRecords, 'artifactTitle' | 'taskTitle'>> = {}
): TabIdentity {
    const serverId = useTabServerId();
    const chats = useChats(serverId);
    const agents = useAgents(serverId);
    const views = useBrowserViews();
    const page = parseTabPage(location);
    const browserTab = page.kind === 'browser' ? (views?.views.get(page.viewId) ?? null) : null;
    return resolveTabIdentity(page, {
        agents: agents.data ?? null,
        artifactTitle: extras.artifactTitle ?? null,
        browserTab,
        chats: chats.data ?? null,
        taskTitle: extras.taskTitle ?? null,
    });
}

export function useTaskTabTitle(shortId: string): string | null {
    const serverId = useTabServerId();
    return useTask(serverId, { shortId }).data?.title ?? null;
}

export function useSharedArtifactTabTitle(
    shared: NonNullable<Extract<TabPage, { kind: 'artifact' }>['shared']>
): string | null {
    const serverId = useTabServerId() ?? '';
    const artifact = useArtifact(serverId, shared.artifactId, shared.revisionId ?? undefined);
    return artifact.data?.artifact.title ?? null;
}

function useTabServerId(): string | undefined {
    const { slug = '' } = useParams();
    return useServer(slug, slug !== '').data?.id;
}
