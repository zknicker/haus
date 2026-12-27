import { Navigate } from 'react-router-dom';
import { useAgents } from '../../../hooks/members/use-agents.ts';
import { useProjects } from '../../../hooks/projects/use-projects.ts';
import { useConnections } from '../../../hooks/servers/use-connections.ts';
import { useReadsLanded } from '../../../lib/use-reads-landed.ts';
import { useServerContext } from '../../servers/server-context.ts';
import { serverSettingsSectionRoute } from '../../servers/server-routes.ts';
import { PageTopbar } from '../../shell/shell-topbar.tsx';
import { SettingsPageColumn } from '../layout/settings-page-column.tsx';
import { ProjectBandMenu } from './project-band-menu.tsx';
import { ProjectCaptainsSection } from './project-captains-section.tsx';
import { ProjectConnectionsSection } from './project-connections-section.tsx';
import { ProjectContextSection } from './project-context-section.tsx';
import { ProjectGeneralSection } from './project-general-section.tsx';
import { ProjectHeader } from './project-header.tsx';

export function ProjectPage({ projectId, serverId }: { projectId: string; serverId: string }) {
    const { server } = useServerContext();
    const projects = useProjects(serverId);
    const project = projects.data?.find((candidate) => candidate.id === projectId);
    const landed = useReadsLanded(useAgents(serverId), useConnections(serverId));

    if (projects.data && !project) {
        return <Navigate replace to={serverSettingsSectionRoute(server.slug, 'projects')} />;
    }
    if (projects.error && !projects.data) {
        return (
            <SettingsPageColumn>
                <p className="text-danger text-sm" role="alert">
                    Couldn’t load this project. Try opening this page again.
                </p>
            </SettingsPageColumn>
        );
    }
    if (!(project && landed)) {
        return null;
    }
    const isArchived = Boolean(project.archivedAt);

    return (
        <>
            {server.role === 'owner' || server.role === 'admin' ? (
                <PageTopbar>
                    <ProjectBandMenu project={project} slug={server.slug} />
                </PageTopbar>
            ) : null}
            <SettingsPageColumn>
                <ProjectHeader project={project} />
                <ProjectGeneralSection project={project} />
                <ProjectCaptainsSection
                    isDisabled={isArchived}
                    projectId={project.id}
                    serverId={serverId}
                />
                <ProjectConnectionsSection isDisabled={isArchived} project={project} />
                <ProjectContextSection project={project} slug={server.slug} />
            </SettingsPageColumn>
        </>
    );
}
