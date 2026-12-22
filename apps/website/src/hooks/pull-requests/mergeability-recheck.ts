import type { PullRequestPageResult } from '@haus/api';

const recheckMs = 2000;
const recheckLimit = 5;

interface PullRequestQuery {
    state: {
        data: PullRequestPageResult | undefined;
        dataUpdateCount: number;
        errorUpdateCount: number;
    };
}

const waits = new WeakMap<PullRequestQuery, { headSha: string | null; readsBefore: number }>();

export function mergeabilityRecheckInterval(query: PullRequestQuery) {
    const { data, dataUpdateCount, errorUpdateCount } = query.state;
    if (data?.kind !== 'page' || data.page.mergeability.state !== 'checking') {
        waits.delete(query);
        return false;
    }
    const { headSha } = data.page.reading;
    const reads = dataUpdateCount + errorUpdateCount;
    const current = waits.get(query);
    const wait = current?.headSha === headSha ? current : { headSha, readsBefore: reads };
    waits.set(query, wait);
    return reads - wait.readsBefore < recheckLimit ? recheckMs : false;
}
