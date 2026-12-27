import type { Project } from '@haus/api';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useProject(serverId: string, projectId: string | undefined) {
    const select = React.useCallback(
        (projects: Project[]) => projects.find((project) => project.id === projectId),
        [projectId]
    );
    return hausTrpc.project.list.useQuery({ serverId }, { ...queryPolicy.syncedSnapshot, select })
        .data;
}
