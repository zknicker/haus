import type { ArtifactUpdatedEvent } from '@haus/api';
import { getQueryKey } from '@trpc/react-query';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import {
    type TargetedReadCoalescer,
    useTargetedReadCoalescer,
} from '../../lib/targeted-read-coalescer.ts';
import { useSubscriptionRestart } from './use-subscription-restart.ts';

export const artifactListingRefreshMs = 300;

export function useArtifactUpdateStream(serverId: string | undefined) {
    const coalescer = useTargetedReadCoalescer();
    const [listings] = React.useState(createListingRefresh);
    React.useEffect(() => () => listings.dispose(), [listings]);
    const stream = useSubscriptionRestart('artifact.onUpdated', serverId, () => {
        if (serverId) {
            invalidateListings(coalescer, serverId);
            invalidateFiles(coalescer, { artifactId: null, serverId });
        }
    });

    const { reset } = hausTrpc.artifact.onUpdated.useSubscription(
        { serverId: serverId ?? '' },
        {
            enabled: serverId !== undefined && stream.open,
            onComplete: () => stream.completed(reset),
            onData: (event) => {
                listings.request(event.serverId, () =>
                    invalidateListings(coalescer, event.serverId)
                );
                invalidateFiles(coalescer, event);
            },
            onError: (error) => stream.failed(error, reset),
            onStarted: stream.started,
        }
    );
}

export function createListingRefresh(windowMs = artifactListingRefreshMs) {
    const windows = new Map<
        string,
        { pending: (() => void) | null; timer: ReturnType<typeof setTimeout> }
    >();
    const open = (serverId: string) => {
        const timer = setTimeout(() => {
            const pending = windows.get(serverId)?.pending;
            windows.delete(serverId);
            if (pending) {
                pending();
                open(serverId);
            }
        }, windowMs);
        windows.set(serverId, { pending: null, timer });
    };
    return {
        dispose() {
            for (const { timer } of windows.values()) {
                clearTimeout(timer);
            }
            windows.clear();
        },
        request(serverId: string, refresh: () => void) {
            const current = windows.get(serverId);
            if (current) {
                current.pending = refresh;
                return;
            }
            refresh();
            open(serverId);
        },
    };
}

function invalidateListings(coalescer: TargetedReadCoalescer, serverId: string) {
    coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.artifact.list, { serverId }) });
    coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.artifact.creators, { serverId }) });
    coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.artifact.byPath, { serverId }) });
    coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.artifact.listDeleted, { serverId }) });
}

function invalidateFiles(
    coalescer: TargetedReadCoalescer,
    { artifactId, serverId }: ArtifactUpdatedEvent
) {
    const file = artifactId ? { artifact_id: artifactId, serverId } : { serverId };
    coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.artifact.get, file) });
    coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.artifact.versions, file) });
    coalescer.invalidate({ queryKey: getQueryKey(hausTrpc.artifact.publicLink, file) });
}
