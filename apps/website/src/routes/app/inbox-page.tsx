import { useServerContext } from '../../features/servers/server-context.ts';
import { PageBand } from '../../features/shell/page-band.tsx';
import { useOpenDecisions } from '../../hooks/decisions/use-open-decisions.ts';
import { useIssueActivity } from '../../hooks/issues/use-issue-activity.ts';
import { useAgents } from '../../hooks/members/use-agents.ts';
import { useMembers } from '../../hooks/servers/use-members.ts';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { useLoadedModule } from '../../lib/loaded-module.ts';
import { useReadsLanded } from '../../lib/use-reads-landed.ts';
import { PageContentPending } from './page-content-pending.tsx';
import { serverRouteModules } from './server-route-modules.ts';

export function InboxPage() {
    const { server } = useServerContext();
    const inbox = useLoadedModule(serverRouteModules.inbox);
    const landed = useReadsLanded(
        useOpenDecisions(server.id),
        useIssueActivity(server.id),
        useAgents(server.id),
        useMembers(server.id)
    );
    useWindowTitle('Inbox');

    return (
        <section aria-label="Inbox" className="flex min-h-0 flex-1 flex-col">
            <PageBand>
                <PageBand.Trail current="Inbox" />
            </PageBand>
            {inbox && landed ? (
                <inbox.DecisionsInbox serverId={server.id} />
            ) : (
                <PageContentPending />
            )}
        </section>
    );
}
