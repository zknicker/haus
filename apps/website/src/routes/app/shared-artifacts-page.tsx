import { lazy, Suspense } from 'react';
import { useParams } from 'react-router-dom';
import { driveRootLabel } from '../../features/artifacts/drive-places.ts';
import { useServerContext } from '../../features/servers/server-context.ts';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { parseArtifactPageKey } from './desktop-page-paths.ts';
import { serverRouteModules } from './server-route-modules.ts';

const DriveWorkspace = lazy(async () => ({
    default: (await serverRouteModules.artifacts()).DriveWorkspace,
}));
const WorkspaceArtifact = lazy(async () => ({
    default: (await import('./artifact-page-route.tsx')).ArtifactPageRoute,
}));

/**
 * `artifacts` is Drive, the shared library; `artifacts/<id>` one shared file.
 * The root, every folder, and every file render in one `DriveWorkspace`, so
 * moving between them only changes its contents: the page header and the
 * file list stay mounted, and the area tree stays mounted between a folder
 * and its files. A workspace target key (`workspaceFile:<agent>:<path>`) is a
 * desktop artifact page from an Agent's workspace instead.
 */
export function SharedArtifactsPage() {
    const { server } = useServerContext();
    const { artifactKey } = useParams();
    const workspacePage = artifactKey ? parseArtifactPageKey(artifactKey) !== null : false;
    useWindowTitle(workspacePage ? 'Workspace' : driveRootLabel);
    if (workspacePage) {
        return (
            <Suspense fallback={null}>
                <WorkspaceArtifact />
            </Suspense>
        );
    }
    return (
        <section aria-label={driveRootLabel} className="flex min-h-0 flex-1 flex-col">
            <Suspense fallback={null}>
                <DriveWorkspace
                    artifactId={artifactKey ?? null}
                    serverId={server.id}
                    slug={server.slug}
                />
            </Suspense>
        </section>
    );
}
