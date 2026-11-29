import type { McpConnection, Project } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Separator, Switch } from '@heroui/react';
import * as React from 'react';
import { useProjectConnection } from '../../../hooks/projects/use-project-connection.ts';
import { useConnections } from '../../../hooks/servers/use-connections.ts';
import { useServerContext } from '../../servers/server-context.ts';
import { SettingsEmptyRow } from '../layout/settings-empty.tsx';
import { SettingsRowError } from '../layout/settings-text.tsx';
import { ConnectionGlyph } from '../mcp/connection-mark.tsx';

export function ProjectConnectionsSection({
    isDisabled,
    project,
}: {
    isDisabled: boolean;
    project: Project;
}) {
    const { server } = useServerContext();
    const connections = useConnections(project.serverId);
    const change = useProjectConnection(project.serverId, project.chatId);
    if (!(connections.data || connections.error)) {
        return null;
    }
    const canEdit = !isDisabled && (server.role === 'owner' || server.role === 'admin');

    return (
        <ProjectConnectionList
            canEdit={canEdit}
            connections={connections.data ?? []}
            error={change.error?.message ?? connections.error?.message}
            isPending={change.isPending}
            onChange={change.setConnection}
            project={project}
        />
    );
}

export function ProjectConnectionList({
    canEdit,
    connections,
    error,
    isPending,
    onChange,
    project,
}: {
    canEdit: boolean;
    connections: readonly McpConnection[];
    error?: string;
    isPending: boolean;
    onChange: (connectionId: string, enabled: boolean) => void;
    project: Project;
}) {
    const usable = connections.filter(
        (connection) => connection.connected && connection.tools.length > 0
    );

    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>Connections</ItemCardGroup.Title>
            </ItemCardGroup.Header>
            <ItemCardGroup>
                {usable.length === 0 ? (
                    <SettingsEmptyRow>
                        No connections yet. Connect one in Settings → Connections.
                    </SettingsEmptyRow>
                ) : null}
                {usable.map((connection, index) => (
                    <React.Fragment key={connection.id}>
                        {index > 0 ? <Separator /> : null}
                        <ItemCard>
                            <ItemCard.Icon>
                                <ConnectionGlyph connection={connection} />
                            </ItemCard.Icon>
                            <ItemCard.Content>
                                <ItemCard.Title>{connection.name}</ItemCard.Title>
                                <ItemCard.Description>
                                    {connection.tools.length}{' '}
                                    {connection.tools.length === 1 ? 'tool' : 'tools'}
                                </ItemCard.Description>
                            </ItemCard.Content>
                            <ItemCard.Action>
                                <Switch
                                    aria-label={`Use ${connection.name} in #${project.name}`}
                                    isDisabled={!canEdit || isPending}
                                    isSelected={connection.grants.some(
                                        (grant) => grant.projectId === project.chatId
                                    )}
                                    onChange={(enabled) => onChange(connection.id, enabled)}
                                >
                                    <Switch.Content>
                                        <Switch.Control>
                                            <Switch.Thumb />
                                        </Switch.Control>
                                    </Switch.Content>
                                </Switch>
                            </ItemCard.Action>
                        </ItemCard>
                    </React.Fragment>
                ))}
            </ItemCardGroup>
            <SettingsRowError>{error}</SettingsRowError>
        </ItemCardGroup>
    );
}
