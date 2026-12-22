import { CaptainActivityStrip } from '../../features/captain-activity/captain-activity-strip.tsx';
import { ServerActivity } from '../../features/servers/activity/server-activity.tsx';
import { useServerContext } from '../../features/servers/server-context.ts';
import { useAgents } from '../../hooks/members/use-agents.ts';
import { useUsage } from '../../hooks/servers/use-usage.ts';
import { useReadsLanded } from '../../lib/use-reads-landed.ts';
import { PageContentPending } from './page-content-pending.tsx';

export function ActivityPageContent() {
    const { server } = useServerContext();
    const landed = useReadsLanded(useAgents(server.id), useUsage(server.id));
    return landed ? (
        <>
            <CaptainActivityStrip className="px-3 pt-3 pb-2" />
            <ServerActivity />
        </>
    ) : (
        <PageContentPending />
    );
}
