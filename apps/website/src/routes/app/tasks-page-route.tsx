import * as React from 'react';
import { PageBand } from '../../features/shell/page-band.tsx';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { serverRouteModules } from './server-route-modules.ts';

const TasksPage = React.lazy(async () => ({
    default: (await serverRouteModules.tasks()).TasksPage,
}));
const TasksBandControls = React.lazy(async () => ({
    default: (await serverRouteModules.tasks()).TasksBandControls,
}));
const TasksViewNav = React.lazy(async () => ({
    default: (await serverRouteModules.tasks()).TasksViewNav,
}));

export function TasksPageRoute() {
    useWindowTitle('Tasks');
    return (
        <section aria-label="Tasks" className="flex min-h-0 flex-1 flex-col">
            <PageBand>
                <PageBand.Trail current="Tasks" />
                <PageBand.Nav>
                    <React.Suspense fallback={null}>
                        <TasksViewNav />
                    </React.Suspense>
                </PageBand.Nav>
                <PageBand.Controls>
                    <React.Suspense fallback={null}>
                        <TasksBandControls />
                    </React.Suspense>
                </PageBand.Controls>
            </PageBand>
            <React.Suspense fallback={<div aria-busy="true" className="min-h-0 flex-1" />}>
                <TasksPage />
            </React.Suspense>
        </section>
    );
}
