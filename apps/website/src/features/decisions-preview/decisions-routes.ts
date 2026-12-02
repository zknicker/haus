import { inboxRoute } from '../servers/server-routes.ts';
import type { Decision } from './decisions.fixture.ts';

export function inboxChatRoute(slug: string, decision?: Decision) {
    const base = `${inboxRoute(slug)}/chat`;
    if (decision?.status !== 'answered') {
        return base;
    }
    return `${base}?state=answered&answer=${encodeURIComponent(decision.answer ?? '')}`;
}

export function inboxGalleryRoute(slug: string) {
    return `${inboxRoute(slug)}/gallery`;
}
