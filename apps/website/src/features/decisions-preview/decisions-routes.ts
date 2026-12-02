import { inboxRoute } from '../servers/server-routes.ts';
import type { Decision } from './decisions.fixture.ts';

export function inboxChatRoute(slug: string, decision?: Decision) {
    const base = `${inboxRoute(slug)}/chat`;
    if (!decision || decision.status === 'open') {
        return base;
    }
    const state =
        decision.status === 'answered'
            ? `state=answered&answer=${encodeURIComponent(decision.answer ?? '')}`
            : `state=skipped&reason=${encodeURIComponent(decision.skipReason ?? '')}`;
    return `${base}?${state}`;
}

export function inboxGalleryRoute(slug: string) {
    return `${inboxRoute(slug)}/gallery`;
}
