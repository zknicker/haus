interface Timers {
    clearTimeout: (handle: ReturnType<typeof setTimeout>) => void;
    setTimeout: (run: () => void, ms: number) => ReturnType<typeof setTimeout>;
}

export function createBrowserWorkspaceLifecycle(
    timers: Timers = {
        clearTimeout: (handle) => clearTimeout(handle),
        setTimeout: (run, ms) => setTimeout(run, ms),
    }
) {
    let pending: {
        reset: () => void;
        serverId: string;
        timer: ReturnType<typeof setTimeout>;
    } | null = null;
    return {
        mount(serverId: string, mount: () => void) {
            const previous = pending;
            pending = null;
            if (previous) {
                timers.clearTimeout(previous.timer);
                if (previous.serverId !== serverId) {
                    previous.reset();
                }
            }
            mount();
        },
        unmount(serverId: string, reset: () => void) {
            if (pending) {
                timers.clearTimeout(pending.timer);
                pending.reset();
            }
            const entry = {
                reset,
                serverId,
                timer: timers.setTimeout(() => {
                    if (pending === entry) {
                        pending = null;
                        reset();
                    }
                }, 0),
            };
            pending = entry;
        },
    };
}

export const browserWorkspaceLifecycle = createBrowserWorkspaceLifecycle();
