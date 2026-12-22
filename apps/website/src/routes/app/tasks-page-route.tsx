import { PageBand } from '../../features/shell/page-band.tsx';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { useLoadedModule } from '../../lib/loaded-module.ts';
import { PageContentPending } from './page-content-pending.tsx';
import { serverRouteModules } from './server-route-modules.ts';

export function TasksPageRoute() {
    const tasks = useLoadedModule(serverRouteModules.tasks);
    useWindowTitle('Tasks');
    return (
        <section aria-label="Tasks" className="flex min-h-0 flex-1 flex-col">
            <PageBand>
                <div className="hidden @md/band:contents">
                    <PageBand.Trail current="Tasks" />
                </div>
                <PageBand.Controls>{tasks ? <tasks.TasksBandControls /> : null}</PageBand.Controls>
            </PageBand>
            {tasks ? <tasks.TasksPage /> : <PageContentPending />}
        </section>
    );
}
