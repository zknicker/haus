import type { Project } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Separator, Switch } from '@heroui/react';
import { Fragment } from 'react';
import { useProjectConnection } from '../../../hooks/projects/use-project-connection.ts';
import { useProjects } from '../../../hooks/projects/use-projects.ts';
import { activeProjects } from '../../../lib/project-homes.ts';
import { SettingsEmptyRow } from '../layout/settings-empty.tsx';
import { ConnectionSection } from './connection-section.tsx';
import type { McpConnection } from './mcp-server-shared.ts';

export function McpProjectAccessSection({
    connection,
    serverId,
}: {
    connection: McpConnection;
    serverId: string;
}) {
    const projects = activeProjects(useProjects(serverId).data ?? []);
    const granted = new Set(connection.projects.map((project) => project.id));

    return (
        <ConnectionSection title="Project access">
            <ItemCardGroup>
                {projects.length > 0 ? (
                    projects.map((project, index) => (
                        <Fragment key={project.id}>
                            {index > 0 ? <Separator /> : null}
                            <ProjectAccessRow
                                connection={connection}
                                granted={granted.has(project.id)}
                                project={project}
                                serverId={serverId}
                            />
                        </Fragment>
                    ))
                ) : (
                    <SettingsEmptyRow>No Projects on this Server yet.</SettingsEmptyRow>
                )}
            </ItemCardGroup>
        </ConnectionSection>
    );
}

function ProjectAccessRow({
    connection,
    granted,
    project,
    serverId,
}: {
    connection: McpConnection;
    granted: boolean;
    project: Project;
    serverId: string;
}) {
    const change = useProjectConnection(serverId, project.id);

    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>{project.name}</ItemCard.Title>
            </ItemCard.Content>
            <ItemCard.Action>
                <Switch
                    aria-label={`Use ${connection.name} in ${project.name}`}
                    isDisabled={!(granted || connection.connected)}
                    isSelected={granted}
                    onChange={(enabled) => change.setConnection(connection.id, enabled)}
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
