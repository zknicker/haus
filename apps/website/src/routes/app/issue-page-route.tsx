import { parseIssueCode } from '@haus/api';
import { Navigate, useParams } from 'react-router-dom';
import { useServerContext } from '../../features/servers/server-context.ts';
import { issuesRoute } from '../../features/servers/server-routes.ts';
import { PageBand } from '../../features/shell/page-band.tsx';
import { useIssueDetail } from '../../hooks/issues/use-issue-list.ts';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { useLoadedModule } from '../../lib/loaded-module.ts';
import { PageContentPending } from './page-content-pending.tsx';
import { serverRouteModules } from './server-route-modules.ts';

export function IssuePageRoute() {
    const { code: param = '' } = useParams();
    const { server } = useServerContext();
    const page = useLoadedModule(serverRouteModules.issue);
    const code = parseIssueCode(param) ? param : null;
    const issue = useIssueDetail(server.id, code).data?.issue;
    const current = issue ? issue.title : (code ?? 'Issue');
    useWindowTitle(current);

    if (!code) {
        return <Navigate replace to={issuesRoute(server.slug)} />;
    }
    return (
        <section aria-label={current} className="flex min-h-0 flex-1 flex-col">
            <PageBand>
                <PageBand.Trail
                    crumbs={[{ href: issuesRoute(server.slug), label: 'Work' }]}
                    current={issue ? { identifier: issue.code, label: issue.title } : current}
                />
                <PageBand.Controls>
                    {page ? <page.IssueBandControls code={code} /> : null}
                </PageBand.Controls>
            </PageBand>
            {page ? <page.IssuePage code={code} key={code} /> : <PageContentPending />}
        </section>
    );
}
