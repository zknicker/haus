import { EmptyState } from '@heroui-pro/react';
import { File01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { bandHeightClassName } from '../shell/section-header.tsx';
import { ArtifactPanelChrome } from './chat-artifact-panel-chrome.tsx';
import type { ChatArtifactPanelState } from './chat-artifact-panel-state.ts';
import { WorkspaceBrowserContent } from './chat-artifact-workspace-content.tsx';
import { ChatSidePaneShell } from './chat-side-pane-shell.tsx';
import { DrivePagePane } from './drive-page-pane.tsx';
import {
    getArtifactPanelTargetKey,
    type HausResourceTarget,
    isWorkspaceResourceTarget,
} from './haus-resource-link.ts';

export function ChatArtifactPanel({
    agentId,
    open = true,
    serverId,
    state,
    takeover = false,
}: {
    agentId: string;
    open?: boolean;
    serverId: string;
    state: ChatArtifactPanelState;
    takeover?: boolean;
}) {
    return (
        <ChatSidePaneShell label="Workspace" open={open && state.visible} takeover={takeover}>
            {(width) => (
                <ArtifactPanelBody
                    agentId={agentId}
                    serverId={serverId}
                    state={state}
                    width={width ?? undefined}
                />
            )}
        </ChatSidePaneShell>
    );
}

function ArtifactPanelBody({
    agentId,
    serverId,
    state,
    width,
}: {
    agentId: string;
    serverId: string;
    state: ChatArtifactPanelState;
    width?: number;
}) {
    const activeTarget = state.targets.find(
        (target) => getArtifactPanelTargetKey(target) === state.activeKey
    );
    const activeAgentId =
        activeTarget && 'agentId' in activeTarget ? (activeTarget.agentId ?? agentId) : agentId;

    return (
        <div
            className="flex h-full min-h-0 min-w-0 flex-1 flex-col"
            style={width ? { width } : undefined}
        >
            <header
                className={`relative z-40 flex ${bandHeightClassName} bg-background shrink-0 items-center`}
                data-window-drag-region=""
            >
                <ArtifactPanelChrome
                    activeKey={state.activeKey}
                    activeTarget={activeTarget}
                    agentId={activeAgentId}
                    onClose={state.toggleVisible}
                    onCloseTarget={state.closeTarget}
                    onOpenTarget={state.open}
                    onSelectTarget={state.setActiveKey}
                    targets={state.targets}
                />
            </header>
            <div className="min-h-0 flex-1">
                {activeTarget ? (
                    <ArtifactPanelContent
                        agentId={activeAgentId}
                        key={
                            isWorkspaceResourceTarget(activeTarget)
                                ? `workspace:${activeAgentId}`
                                : state.activeKey
                        }
                        onOpenTarget={state.open}
                        serverId={serverId}
                        target={activeTarget}
                    />
                ) : (
                    <ArtifactPanelEmpty
                        detail="Open a workspace file from the + menu, or a page or file linked in chat."
                        title="Nothing open"
                    />
                )}
            </div>
        </div>
    );
}

function ArtifactPanelContent({
    agentId,
    onOpenTarget,
    serverId,
    target,
}: {
    agentId: string;
    onOpenTarget: (target: HausResourceTarget) => void;
    serverId: string;
    target: HausResourceTarget;
}) {
    const openWorkspaceFile = React.useCallback(
        (path: null | string) => {
            if (path) {
                onOpenTarget({
                    agentId: 'agentId' in target ? (target.agentId ?? agentId) : agentId,
                    kind: 'workspaceFile',
                    path,
                });
            }
        },
        [agentId, onOpenTarget, target]
    );

    if (target.kind === 'drivePage') {
        return <DrivePagePane serverId={serverId} target={{ ...target, agentId }} />;
    }

    return (
        <WorkspaceBrowserContent
            agentId={agentId}
            initialDirectoryPath={workspaceInitialDirectory(target)}
            onSelectPath={openWorkspaceFile}
            selectedPath={target.kind === 'workspaceFile' ? target.path : null}
            serverId={serverId}
        />
    );
}

function workspaceInitialDirectory(target: HausResourceTarget) {
    if (target.kind === 'workspaceFile') {
        return target.path.split('/').slice(0, -1).join('/');
    }
    return target.path;
}

function ArtifactPanelEmpty({ detail, title }: { detail: string; title: string }) {
    return (
        <div className="grid h-full min-h-0 place-items-center">
            <EmptyState>
                <EmptyState.Header>
                    <EmptyState.Media variant="icon">
                        <Icon aria-hidden="true" icon={File01Icon} />
                    </EmptyState.Media>
                    <EmptyState.Title>{title}</EmptyState.Title>
                    <EmptyState.Description>{detail}</EmptyState.Description>
                </EmptyState.Header>
            </EmptyState>
        </div>
    );
}
