import type { Agent } from '@haus/api';
import { EmptyState } from '@heroui-pro/react';
import { ComputerIcon, Folder01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../../../components/ui/icon.tsx';
import { useComputers } from '../../../hooks/servers/use-computers.ts';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { WorkspaceBrowserContent } from '../../chats/chat-artifact-workspace-content.tsx';
import { normalizeWorkspacePath } from '../../chats/chat-artifact-workspace-model.ts';
import {
    type WorkspaceBarPlacement,
    WorkspacePageToolbar,
} from '../../chats/chat-artifact-workspace-toolbar.tsx';
import { AgentReminders } from './agent-reminders.tsx';
import { AgentTriggers } from './agent-triggers.tsx';

export { AgentActivity } from './agent-activity.tsx';

export function AgentAutomations({ agent, server }: { agent: Agent; server: ServerDetail }) {
    return (
        <>
            <AgentReminders agent={agent} server={server} />
            <AgentTriggers agent={agent} server={server} />
        </>
    );
}

export type WorkspaceAvailability = 'available' | 'computer-offline' | 'loading' | 'restricted';

export function resolveWorkspaceAvailability({
    computerId,
    computers,
    role,
}: {
    computerId: string;
    computers:
        | Array<{
              health: 'degraded' | 'healthy' | 'offline' | 'update-required';
              id: string;
          }>
        | undefined;
    role: ServerDetail['role'];
}) {
    if (role === 'member') {
        return 'restricted' satisfies WorkspaceAvailability;
    }
    if (!computers) {
        return 'loading' satisfies WorkspaceAvailability;
    }
    const computer = computers.find((candidate) => candidate.id === computerId);
    return (
        computer?.health === 'healthy' ? 'available' : 'computer-offline'
    ) satisfies WorkspaceAvailability;
}

export function AgentWorkspace({
    agent,
    barPlacement,
    server,
    toolbarLeading,
    menuSections,
}: {
    agent: Agent;
    barPlacement: Extract<WorkspaceBarPlacement, 'band' | 'column'>;
    server: ServerDetail;
    toolbarLeading?: React.ReactNode;
    menuSections?: React.ReactNode;
}) {
    const canView = server.role !== 'member';
    const computers = useComputers(server.id, { enabled: canView });
    const availability = resolveWorkspaceAvailability({
        computerId: agent.computerId,
        computers: computers.data,
        role: server.role,
    });
    const openFile = useWorkspaceFileParam();

    const unavailableBar = (
        <WorkspacePageToolbar
            leading={toolbarLeading}
            menuSections={menuSections}
            placement={barPlacement}
            selectedPath={null}
            title={null}
        />
    );

    if (availability === 'restricted') {
        return (
            <TabEmptyState
                bar={unavailableBar}
                description="Only workspace owners and admins can inspect raw Captain workspace files."
                icon={Folder01Icon}
                title="Workspace Unavailable"
            />
        );
    }

    if (availability === 'computer-offline') {
        return (
            <TabEmptyState
                bar={unavailableBar}
                description={`Workspace files will be browsable again once ${agent.displayName}'s device reconnects.`}
                icon={ComputerIcon}
                title="Device offline"
            />
        );
    }

    return (
        <WorkspaceBrowserContent
            agentId={agent.id}
            onSelectPath={openFile.select}
            pageBarPlacement={barPlacement}
            pageMenuSections={menuSections}
            pageTitle={null}
            pageToolbarLeading={toolbarLeading}
            railVariant="sidebar"
            selectedPath={openFile.path}
            serverId={server.id}
            treeSide="end"
        />
    );
}

function useWorkspaceFileParam() {
    const [searchParams, setSearchParams] = useSearchParams();
    const path = normalizeWorkspacePath(searchParams.get('file') ?? '') || null;
    const select = React.useCallback(
        (next: null | string) => {
            setSearchParams(
                (params) => {
                    const updated = new URLSearchParams(params);
                    const normalized = next ? normalizeWorkspacePath(next) : '';
                    if (normalized) {
                        updated.set('file', normalized);
                    } else {
                        updated.delete('file');
                    }
                    return updated;
                },
                { replace: true }
            );
        },
        [setSearchParams]
    );
    return { path, select };
}

function TabEmptyState({
    bar,
    description,
    icon,
    title,
}: {
    bar: React.ReactNode;
    description: string;
    icon: Parameters<typeof Icon>[0]['icon'];
    title: string;
}) {
    return (
        <div className="flex h-full min-h-0 flex-col">
            {bar}
            <EmptyState>
                <EmptyState.Header>
                    <EmptyState.Media variant="icon">
                        <Icon icon={icon} />
                    </EmptyState.Media>
                    <EmptyState.Title>{title}</EmptyState.Title>
                    <EmptyState.Description>{description}</EmptyState.Description>
                </EmptyState.Header>
            </EmptyState>
        </div>
    );
}
