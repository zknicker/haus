import type { ChatPaneTarget } from '@haus/api';
import {
    formatChatPaneTargetLink,
    isWorkspaceChatPaneTarget,
    parseChatPaneTargetLink,
} from '@haus/api/pane-links';

export type WorkspaceResourceTarget = Extract<ChatPaneTarget, { kind: `workspace${string}` }> & {
    agentId?: string;
};

export interface DrivePageTarget {
    agentId?: string;
    kind: 'drivePage';
    path: string;
    revisionId?: string;
}

export type HausResourceTarget =
    | DrivePageTarget
    | Exclude<ChatPaneTarget, { kind: `workspace${string}` }>
    | WorkspaceResourceTarget;

export const parseHausResourceLink = parseChatPaneTargetLink;
export const formatHausResourceLink = formatChatPaneTargetLink;
export { isWorkspaceChatPaneTarget };

export function isWorkspaceResourceTarget(
    target: HausResourceTarget
): target is WorkspaceResourceTarget {
    return target.kind !== 'drivePage' && isWorkspaceChatPaneTarget(target);
}

export function getArtifactPanelTargetKey(target: HausResourceTarget) {
    if (target.kind === 'drivePage') {
        return `drivePage:${target.agentId ?? ''}:${target.revisionId ?? ''}:${target.path}`;
    }
    const agentKey = 'agentId' in target && target.agentId ? `${target.agentId}:` : '';
    return `${target.kind}:${agentKey}${target.path}`;
}

export function bindWorkspaceTargetToAgent(
    target: HausResourceTarget,
    agentId: string | undefined
) {
    if (!(agentId && (target.kind === 'drivePage' || isWorkspaceResourceTarget(target)))) {
        return target;
    }
    return { ...target, agentId } satisfies HausResourceTarget;
}

export function getArtifactPanelTargetLabel(target: HausResourceTarget) {
    if (target.kind === 'workspaceDirectory' || target.kind === 'workspaceRoot') {
        return 'Workspace';
    }

    const label = target.path.split('/').filter(Boolean).at(-1);
    return label && label.length > 0 ? label : target.path;
}
