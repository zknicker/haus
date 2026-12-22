import { isTaskShortId } from '@haus/api';
import { Navigate, useParams } from 'react-router-dom';
import { useServerContext } from '../../features/servers/server-context.ts';
import { tasksRoute } from '../../features/servers/server-routes.ts';
import { PageBand } from '../../features/shell/page-band.tsx';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { useTaskParent } from '../../hooks/tasks/use-task-parent.ts';
import { useTask } from '../../hooks/tasks/use-task.ts';
import { useLoadedModule } from '../../lib/loaded-module.ts';
import { PageContentPending } from './page-content-pending.tsx';
import { serverRouteModules } from './server-route-modules.ts';

export function TaskPageRoute() {
    const { shortId: param = '' } = useParams();
    const { server } = useServerContext();
    const page = useLoadedModule(serverRouteModules.task);
    const shortId = isTaskShortId(param) ? param : null;
    const task = useTask(server.id, shortId ? { shortId } : undefined).data;
    const parent = useTaskParent(server.id, task);
    const current = task ? task.title : 'Task';
    useWindowTitle(current);

    if (!shortId) {
        return <Navigate replace to={tasksRoute(server.slug)} />;
    }
    return (
        <section aria-label={current} className="flex min-h-0 flex-1 flex-col">
            <PageBand>
                <PageBand.Trail
                    crumbs={[
                        { href: tasksRoute(server.slug), label: 'Tasks' },
                        ...(parent ? [parent] : []),
                    ]}
                    navigates={Boolean(parent)}
                    current={current}
                />
                <PageBand.Controls>
                    {page ? <page.TaskBandControls shortId={shortId} /> : null}
                </PageBand.Controls>
            </PageBand>
            {page ? <page.TaskPage shortId={shortId} /> : <PageContentPending />}
        </section>
    );
}
