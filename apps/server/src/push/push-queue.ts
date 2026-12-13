export interface PushQueue {
    drain(): Promise<void>;
    enqueue(task: () => Promise<void>, delayMs?: number): boolean;
}

export function createPushQueue(options: { concurrency: number; maxBacklog: number }) {
    const waiting: Array<() => Promise<void>> = [];
    let delayed = 0;
    let running = 0;
    let idle: Array<() => void> = [];

    const isIdle = () => running === 0 && waiting.length === 0 && delayed === 0;

    const settleIdle = () => {
        if (isIdle()) {
            const resolvers = idle;
            idle = [];
            for (const resolve of resolvers) {
                resolve();
            }
        }
    };

    const pump = () => {
        while (running < options.concurrency && waiting.length > 0) {
            const task = waiting.shift() as () => Promise<void>;
            running += 1;
            void task()
                .catch(() => undefined)
                .finally(() => {
                    running -= 1;
                    pump();
                    settleIdle();
                });
        }
    };

    return {
        drain() {
            if (isIdle()) {
                return Promise.resolve();
            }
            return new Promise((resolve) => idle.push(resolve));
        },
        enqueue(task, delayMs = 0) {
            if (waiting.length + delayed >= options.maxBacklog) {
                return false;
            }
            if (delayMs <= 0) {
                waiting.push(task);
                pump();
                return true;
            }
            delayed += 1;
            setTimeout(() => {
                delayed -= 1;
                waiting.push(task);
                pump();
            }, delayMs);
            return true;
        },
    } satisfies PushQueue;
}
