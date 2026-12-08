export interface LockManagerApi {
    request(
        name: string,
        options: { signal: AbortSignal },
        callback: () => Promise<void>
    ): Promise<unknown>;
}

export interface NotificationLeadership {
    isLeader(): boolean;
    release(): void;
}

export function claimNotificationLeadership(
    name: string,
    locks: LockManagerApi | undefined
): NotificationLeadership {
    if (!locks) {
        return { isLeader: () => true, release: () => undefined };
    }
    let leader = false;
    let releaseHeld: (() => void) | undefined;
    const controller = new AbortController();
    locks
        .request(name, { signal: controller.signal }, () => {
            leader = true;
            return new Promise<void>((resolve) => {
                releaseHeld = resolve;
            });
        })
        .catch((error: unknown) => {
            if (!(error instanceof DOMException && error.name === 'AbortError')) {
                throw error;
            }
        });
    return {
        isLeader: () => leader,
        release: () => {
            leader = false;
            controller.abort();
            releaseHeld?.();
        },
    };
}

export function platformLocks(): LockManagerApi | undefined {
    return typeof navigator === 'undefined' ? undefined : navigator.locks;
}
