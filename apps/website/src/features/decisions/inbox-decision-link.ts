import { inboxRoute } from '../servers/server-routes.ts';

export const linkedDecisionParam = 'd';

export function inboxDecisionRoute(slug: string, decisionId: string) {
    return `${inboxRoute(slug)}?${new URLSearchParams({ [linkedDecisionParam]: decisionId })}`;
}
