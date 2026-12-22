import type { Project } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { changeItem, shown } from '../../lib/instant-write.ts';

export function projectShown(
    serverId: string,
    projectId: string,
    change: (project: Project) => Project
) {
    return shown(hausTrpc.project.list, { serverId }, (projects) =>
        changeItem(projects, (project) => project.chatId === projectId, change)
    );
}
