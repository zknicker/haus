export interface IdleRead {
    key: string;
    read: () => Promise<unknown>;
}

export type IdleReads = ReturnType<typeof createIdleReads>;

export function createIdleReads({
    concurrency,
    schedule,
}: {
    concurrency: number;
    schedule: (run: () => void) => () => void;
}) {
    const attempted = new Set<string>();
    const queue: IdleRead[] = [];
    const cancels = new Set<() => void>();
    let active = 0;
    let disposed = false;

    const pump = () => {
        while (!disposed && active < concurrency) {
            const next = queue.shift();
            if (!next) {
                return;
            }
            active += 1;
            const cancel = schedule(() => {
                cancels.delete(cancel);
                if (disposed) {
                    return;
                }
                void next.read().finally(() => {
                    active -= 1;
                    pump();
                });
            });
            cancels.add(cancel);
        }
    };

    return {
        dispose() {
            disposed = true;
            queue.length = 0;
            for (const cancel of cancels) {
                cancel();
            }
            cancels.clear();
        },
        enqueue(reads: readonly IdleRead[]) {
            for (const read of reads) {
                if (!attempted.has(read.key)) {
                    attempted.add(read.key);
                    queue.push(read);
                }
            }
            pump();
        },
    };
}

export function scheduleIdle(run: () => void) {
    if (typeof window.requestIdleCallback === 'function') {
        const id = window.requestIdleCallback(run, { timeout: 3000 });
        return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(run, 250);
    return () => window.clearTimeout(id);
}
