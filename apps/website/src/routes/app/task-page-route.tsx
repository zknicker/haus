import { isTaskShortId } from '@haus/api';
import { Breadcrumbs } from '@heroui/react';
import { Navigate, useParams } from 'react-router-dom';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { captainChatRoute } from '../../features/agent-panel/captain-chat-route.ts';
import { useServerContext } from '../../features/servers/server-context.ts';
import { tasksRoute } from '../../features/servers/server-routes.ts';
import { bandCrumbSeparator } from '../../features/shell/band-breadcrumbs.tsx';
import { PageBand } from '../../features/shell/page-band.tsx';
import { useAgentMark } from '../../hooks/members/use-agents.ts';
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
    const captainId = task && !parent ? task.captainId : null;
    const captain = useAgentMark(server.id, captainId ?? '');
    const current = task ? task.title : 'Task';
    useWindowTitle(current);

    if (!shortId) {
        return <Navigate replace to={tasksRoute(server.slug)} />;
    }
    return (
        <section aria-label={current} className="flex min-h-0 flex-1 flex-col">
            <PageBand>
                <nav aria-label="Breadcrumb" className="focus-room min-w-0 overflow-hidden">
                    <Breadcrumbs separator={bandCrumbSeparator}>
                        {parent ? (
                            <Breadcrumbs.Item onPress={parent.onPress}>
                                <span className="block max-w-[35cqi] truncate" title={parent.label}>
                                    {parent.label}
                                </span>
                            </Breadcrumbs.Item>
                        ) : null}
                        {captain ? (
                            <Breadcrumbs.Item href={captainChatRoute(server.slug, captain.id)}>
                                <span className="flex min-w-0 items-center gap-1.5">
                                    <span aria-hidden="true" className="contents">
                                        <EntityAvatar
                                            name={captain.displayName}
                                            size={22}
                                            src={captain.avatarUrl}
                                        />
                                    </span>
                                    <span
                                        className="max-w-[35cqi] truncate"
                                        title={captain.displayName}
                                    >
                                        {captain.displayName}
                                    </span>
                                </span>
                            </Breadcrumbs.Item>
                        ) : null}
                        <Breadcrumbs.Item>
                            <span className="font-semibold" title={current}>
                                {current}
                            </span>
                        </Breadcrumbs.Item>
                    </Breadcrumbs>
                </nav>
                <PageBand.Controls>
                    {page ? <page.TaskBandControls shortId={shortId} /> : null}
                </PageBand.Controls>
            </PageBand>
            {page ? <page.TaskPage shortId={shortId} /> : <PageContentPending />}
        </section>
    );
}
