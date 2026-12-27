import * as z from 'zod';

const targetInfo = z.object({
    targetId: z.string(),
    openerId: z.string(),
    type: z.literal('page'),
    url: z.string(),
});
const target = z.object({ targetInfo });
const attached = target.extend({ sessionId: z.string() });
const detached = z.object({ sessionId: z.string() });

export function webOrigin(value: string) {
    const url = URL.parse(value);
    return url && (url.protocol === 'http:' || url.protocol === 'https:') ? url.origin : null;
}

export function browserTargets(
    openerId: string,
    send: (method: string, params: Record<string, unknown>) => number,
    show: (popup?: { sessionId: string; origin: string }) => void
) {
    let pending: number | undefined;
    let session: string | undefined;
    send('Target.setDiscoverTargets', { discover: true, filter: [{ type: 'page' }] });
    return (event: { id?: number; method?: string; params?: unknown }) => {
        if (pending !== undefined && event.id === pending) {
            pending = undefined;
            return true;
        }
        if (event.method === 'Target.detachedFromTarget') {
            const result = detached.safeParse(event.params);
            if (result.success && result.data.sessionId === session) {
                session = undefined;
                show();
            }
            return true;
        }
        if (event.method === 'Target.attachedToTarget') {
            const result = attached.safeParse(event.params);
            if (result.success) {
                const { targetInfo: info, sessionId } = result.data;
                const origin = webOrigin(info.url);
                if (info.openerId === openerId && origin && !session) {
                    session = sessionId;
                    show({ sessionId, origin });
                } else {
                    send('Target.detachFromTarget', { sessionId });
                }
            }
            return true;
        }
        if (
            event.method !== 'Target.targetCreated' &&
            event.method !== 'Target.targetInfoChanged'
        ) {
            return false;
        }
        const info = target.safeParse(event.params).data?.targetInfo;
        if (!session && !pending && info?.openerId === openerId && webOrigin(info.url)) {
            pending = send('Target.attachToTarget', { targetId: info.targetId, flatten: true });
        }
        return true;
    };
}
