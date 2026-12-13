import type { Agent } from '@haus/api';
import { ItemCardGroup } from '@heroui-pro/react';
import type * as React from 'react';
import { useComputers } from '../../../hooks/servers/use-computers.ts';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { canOpenCaptainDrill } from '../../agent-panel/agent-panel-model.ts';
import { AgentMachineRow } from './agent-machine-row.tsx';
import { AgentPermissions } from './agent-permissions.tsx';
import { AgentRuntime } from './agent-runtime.tsx';
import { AgentSkills } from './agent-skills.tsx';
import { ProfileListSection } from './profile-list-section.tsx';

export function AgentMachineSection({ agent, server }: { agent: Agent; server: ServerDetail }) {
    const canEdit = server.role === 'owner' || server.role === 'admin';
    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup className="overflow-hidden">
                <AgentMachineRow agent={agent} canEdit={canEdit} />
            </ItemCardGroup>
        </ItemCardGroup>
    );
}

export function AgentModelSection({ agent, server }: { agent: Agent; server: ServerDetail }) {
    const computers = useComputers(server.id);
    const computer = computers.data?.find((candidate) => candidate.id === agent.computerId);
    return (
        <AgentRuntime
            agent={agent}
            canEdit={server.role === 'owner' || server.role === 'admin'}
            computerHealth={computer?.health}
            serverId={server.id}
        />
    );
}

export function AgentSkillsSection({ agent, server }: { agent: Agent; server: ServerDetail }) {
    const computers = useComputers(server.id);
    const inventory = computers.data?.find(
        (candidate) => candidate.id === agent.computerId
    )?.reportedInventory;

    if (computers.data) {
        return (
            <AgentSkills
                agent={agent}
                canEdit={server.role === 'owner' || server.role === 'admin'}
                imports={inventory?.agentSkillImports ?? []}
                server={server}
                skillSources={inventory?.importableSkills ?? []}
                skills={
                    inventory?.agentSkills?.find((entry) => entry.agentId === agent.id)?.skills ??
                    []
                }
            />
        );
    }
    return (
        <SectionShell title="Skills">
            {computers.error ? (
                <SectionError message={computers.error.message} />
            ) : (
                <SectionPending label="Loading Skills" />
            )}
        </SectionShell>
    );
}

export function AgentPermissionsSection({ agent, server }: { agent: Agent; server: ServerDetail }) {
    return (
        <AgentPermissions
            agent={agent}
            canManage={canOpenCaptainDrill('permissions', server.role)}
            serverId={server.id}
        />
    );
}

function SectionShell({ children, title }: { children: React.ReactNode; title: string }) {
    return <ProfileListSection title={title}>{children}</ProfileListSection>;
}

function SectionError({ message }: { message: string }) {
    return (
        <p className="text-danger px-4 py-3 text-sm" role="alert">
            {message}
        </p>
    );
}

function SectionPending({ label }: { label: string }) {
    return (
        <div aria-busy="true" className="min-h-16">
            <span className="sr-only">{label}</span>
        </div>
    );
}
