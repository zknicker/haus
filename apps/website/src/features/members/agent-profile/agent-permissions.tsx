import type { Agent } from '@haus/api';
import { ItemCard } from '@heroui-pro/react';
import { Switch } from '@heroui/react';
import { useAgentConnectionAdmin } from '../../../hooks/members/use-agent-connection-admin.ts';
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
