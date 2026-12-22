import { PageBand } from '../../features/shell/page-band.tsx';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { useLoadedModule } from '../../lib/loaded-module.ts';
import { PageContentPending } from './page-content-pending.tsx';
import { serverRouteModules } from './server-route-modules.ts';

export function IssuesPageRoute() {
    const issues = useLoadedModule(serverRouteModules.issues);
    useWindowTitle('Work');
    return (
        <section aria-label="Issues" className="flex min-h-0 flex-1 flex-col">
            <PageBand>
                <div className="hidden @md/band:contents">
                    <PageBand.Trail current="Work" />
                </div>
                <PageBand.Controls>
                    {issues ? <issues.IssuesBandControls /> : null}
                </PageBand.Controls>
            </PageBand>
            {issues ? <issues.IssuesPage /> : <PageContentPending />}
        </section>
    );
}
