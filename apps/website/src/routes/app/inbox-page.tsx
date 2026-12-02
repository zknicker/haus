import * as React from 'react';
import { useServerContext } from '../../features/servers/server-context.ts';
import { PageBand } from '../../features/shell/page-band.tsx';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { serverRouteModules } from './server-route-modules.ts';

const DecisionsInbox = React.lazy(async () => ({
    default: (await serverRouteModules.inbox()).DecisionsInbox,
}));

/** The Inbox: the Decisions waiting on the viewer, under a "Haus › Inbox" band. */
export function InboxPage() {
    const { server } = useServerContext();
    useWindowTitle('Inbox');

    return (
        <section aria-label="Inbox" className="flex min-h-0 flex-1 flex-col">
            <PageBand>
                <PageBand.Trail current="Inbox" />
            </PageBand>
            <React.Suspense fallback={<div aria-busy="true" className="min-h-0 flex-1" />}>
                <DecisionsInbox serverId={server.id} />
            </React.Suspense>
        </section>
    );
}
