import type { AdventEntry } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';

export type AdventCalendarRead =
    | { readonly status: 'pending' }
    | { readonly status: 'error' }
    | { readonly entries: readonly AdventEntry[]; readonly status: 'success' };

const adventCalendarFreshMs = 12 * 60 * 60_000;

export function useAdventCalendar(
    serverId: string,
    year: number,
    throughDay: number
): AdventCalendarRead {
    const query = hausTrpc.advent.calendar.useQuery(
        { serverId, throughDay, timeZone: localTimeZone(), year },
        { gcTime: adventCalendarFreshMs, staleTime: adventCalendarFreshMs }
    );
    if (query.data) {
        return { entries: query.data.entries, status: 'success' };
    }
    return query.isError ? { status: 'error' } : { status: 'pending' };
}

function localTimeZone() {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}
