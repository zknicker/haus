import { useParams } from 'react-router-dom';
import { driveRootLabel } from '../../features/artifacts/drive-places.ts';
import { useServerContext } from '../../features/servers/server-context.ts';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { useLoadedModule } from '../../lib/loaded-module.ts';
import { parseArtifactPageKey } from './desktop-page-paths.ts';
import { PageContentPending } from './page-content-pending.tsx';
import { serverRouteModules } from './server-route-modules.ts';

export function SharedArtifactsPage() {
    const { artifactKey } = useParams();
    const workspacePage = artifactKey ? parseArtifactPageKey(artifactKey) !== null : false;
    useWindowTitle(workspacePage ? 'Workspace' : driveRootLabel);
    return workspacePage ? <WorkspaceArtifact /> : <Drive artifactId={artifactKey ?? null} />;
}

function WorkspaceArtifact() {
    const page = useLoadedModule(serverRouteModules.workspaceArtifact);
    return page ? <page.ArtifactPageRoute /> : <PageContentPending />;
}

function Drive({ artifactId }: { artifactId: string | null }) {
    const { server } = useServerContext();
    const drive = useLoadedModule(serverRouteModules.artifacts);
    return (
        <section aria-label={driveRootLabel} className="flex min-h-0 flex-1 flex-col">
            {drive ? (
                <drive.DriveWorkspace
                    artifactId={artifactId}
                    serverId={server.id}
                    slug={server.slug}
                />
            ) : (
                <PageContentPending />
            )}
        </section>
    );
}
