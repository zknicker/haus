import type { SteerResult } from '../turn/runtime-driver.ts';

interface QueuedSteer {
    readonly placement: ReturnType<typeof Promise.withResolvers<boolean>>;
    readonly text: string;
}

export const delivered: SteerResult = { delivered: true };
export const idle: SteerResult = { delivered: false, reason: 'idle' };

export function refused(error: unknown) {
    const result: SteerResult = { delivered: false, error, reason: 'failed' };
    return result;
}

export class CodexSteers {
    private readonly queued = new Map<string, QueuedSteer>();
    private readonly withdrawn: string[] = [];

    add(text: string) {
        const id = crypto.randomUUID();
        const steer: QueuedSteer = { placement: Promise.withResolvers(), text };
        this.queued.set(id, steer);
        return { id, placed: steer.placement.promise };
    }

    placed(id: string) {
        this.queued.get(id)?.placement.resolve(true);
        this.queued.delete(id);
    }

    refused(id: string) {
        this.queued.delete(id);
    }

    close() {
        for (const steer of this.queued.values()) {
            this.withdrawn.push(steer.text);
            steer.placement.resolve(false);
        }
        this.queued.clear();
    }

    unconsumed() {
        return [...this.withdrawn];
    }
}
