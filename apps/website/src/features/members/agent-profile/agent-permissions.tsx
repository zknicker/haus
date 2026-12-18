import type { Agent } from '@haus/api';
import { ItemCard } from '@heroui-pro/react';
import { Switch } from '@heroui/react';
import { useAgentConnectionAdmin } from '../../../hooks/members/use-agent-connection-admin.ts';
import { useAgentProactiveWork } from '../../../hooks/members/use-agent-proactive-work.ts';
import { SettingsRowError } from '../../settings/layout/settings-text.tsx';
import { ProfileListSection } from './profile-list-section.tsx';

export function AgentPermissions({
    agent,
    canManage,
    serverId,
}: {
    agent: Agent;
    canManage: boolean;
    serverId: string;
}) {
    if (!canManage) {
        return null;
    }
    return (
        <ProfileListSection title="Permissions">
            <ProactiveWorkRow agent={agent} serverId={serverId} />
            <ManageConnectionsRow agent={agent} serverId={serverId} />
        </ProfileListSection>
    );
}

function ManageConnectionsRow({ agent, serverId }: { agent: Agent; serverId: string }) {
    const admin = useAgentConnectionAdmin(serverId, agent.id);

    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>Manage connections</ItemCard.Title>
                <ItemCard.Description>
                    Can add connections to any Project and remove them
                </ItemCard.Description>
            </ItemCard.Content>
            <ItemCard.Action>
                <Switch
                    aria-label={`Let ${agent.displayName} manage connections`}
                    isDisabled={admin.isPending}
                    isSelected={agent.connectionAdmin}
                    onChange={admin.setConnectionAdmin}
                >
                    <Switch.Content>
                        <Switch.Control>
                            <Switch.Thumb />
                        </Switch.Control>
                    </Switch.Content>
                </Switch>
            </ItemCard.Action>
        </ItemCard>
    );
}

function ProactiveWorkRow({ agent, serverId }: { agent: Agent; serverId: string }) {
    const pickup = useAgentProactiveWork(serverId, agent.id);

    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>Proactive work</ItemCard.Title>
                <ItemCard.Description>
                    Pick up assigned Todos when idle. Pausing leaves current work running.
                </ItemCard.Description>
                <SettingsRowError>{pickup.error?.message}</SettingsRowError>
            </ItemCard.Content>
            <ItemCard.Action>
                <Switch
                    aria-label={`Proactive work for ${agent.displayName}`}
                    isDisabled={pickup.isPending}
                    isSelected={agent.proactiveWork}
                    onChange={pickup.setProactiveWork}
                >
                    <Switch.Content>
                        <Switch.Control>
                            <Switch.Thumb />
                        </Switch.Control>
                    </Switch.Content>
                </Switch>
            </ItemCard.Action>
        </ItemCard>
    );
}
