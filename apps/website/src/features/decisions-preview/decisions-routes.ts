import { serverRoute } from '../servers/server-routes.ts';

export function decisionsRoute(slug: string) {
    return `${serverRoute(slug)}/decisions`;
}

export function decisionChatRoute(slug: string, id: string) {
    return `${decisionsRoute(slug)}?chat=${encodeURIComponent(id)}`;
}
