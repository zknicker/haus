import { parseGithubPullRequestUrl } from '@haus/api';
import * as React from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useServerContext } from '../../features/servers/server-context.ts';
import { tasksRoute } from '../../features/servers/server-routes.ts';
import { PageBand } from '../../features/shell/page-band.tsx';
import { useKnownPullRequest } from '../../hooks/pull-requests/use-pull-request.ts';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { serverRouteModules } from './server-route-modules.ts';

const PullRequestPage = React.lazy(async () => ({
    default: (await serverRouteModules.pullRequest()).PullRequestPage,
}));
const PullRequestBandControls = React.lazy(async () => ({
    default: (await serverRouteModules.pullRequest()).PullRequestBandControls,
}));

export function PullRequestPageRoute() {
    const { number = '', owner = '', repo = '' } = useParams();
    const { server } = useServerContext();
    const pull = parseGithubPullRequestUrl(`https://github.com/${owner}/${repo}/pull/${number}`);
    const known = useKnownPullRequest(pull ? { ...pull, serverId: server.id } : null);
    const title = known?.kind === 'page' ? known.page.reading.title : null;
    const identifier = pull ? `${pull.repository}#${pull.number}` : 'Pull request';
    useWindowTitle(title ?? identifier);

    if (!pull) {
        return <Navigate replace to={tasksRoute(server.slug)} />;
    }
    return (
        <section aria-label={title ?? identifier} className="flex min-h-0 flex-1 flex-col">
            <PageBand>
                <PageBand.Trail
                    crumbs={[{ href: tasksRoute(server.slug), label: 'Tasks' }]}
                    current={title ? { identifier: `#${pull.number}`, label: title } : identifier}
                />
                <PageBand.Controls>
                    <React.Suspense fallback={null}>
                        <PullRequestBandControls {...pull} />
                    </React.Suspense>
                </PageBand.Controls>
            </PageBand>
            <React.Suspense fallback={<div aria-busy="true" className="min-h-0 flex-1" />}>
                <PullRequestPage {...pull} key={identifier} />
            </React.Suspense>
        </section>
    );
}
