import { PageBand } from '../../features/shell/page-band.tsx';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { useLoadedModule } from '../../lib/loaded-module.ts';
import { PageContentPending } from './page-content-pending.tsx';
import { serverRouteModules } from './server-route-modules.ts';

export function ActivityPage() {
    const activity = useLoadedModule(serverRouteModules.activity);
    useWindowTitle('Activity');

    return (
        <section aria-label="Activity" className="flex min-h-0 flex-1 flex-col">
            <PageBand>
                <PageBand.Trail current="Activity" />
            </PageBand>
            <div
                className="@container min-h-0 flex-1 overflow-y-auto pb-16 [scrollbar-gutter:stable]"
                data-page-scroll=""
            >
                {activity ? <activity.ActivityPageContent /> : <PageContentPending />}
            </div>
        </section>
    );
}
