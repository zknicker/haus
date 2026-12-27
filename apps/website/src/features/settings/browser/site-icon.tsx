import { Favicon } from '../../../components/ui/favicon.tsx';
import { hausTrpc } from '../../../lib/haus-server.tsx';
import { queryPolicy } from '../../../lib/query-policy.ts';

export function SiteIcon({
    serverId,
    domain,
    computerId,
}: {
    serverId: string;
    domain: string;
    computerId: string;
}) {
    const icon = hausTrpc.browser.siteIcon.useQuery(
        { serverId, domain, computerId },
        { ...queryPolicy.localConfig, retry: false, refetchOnWindowFocus: false }
    );
    return <Favicon url={icon.data ?? null} />;
}
