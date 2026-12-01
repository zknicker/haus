import { inboxRoute } from '../servers/server-routes.ts';

export function decisionChatRoute(slug: string, id: string) {
    return `${inboxRoute(slug)}?chat=${encodeURIComponent(id)}`;
}
