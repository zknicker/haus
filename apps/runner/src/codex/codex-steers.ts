import type { SteerResult } from '../turn/runtime-driver.ts';
import type { CodexItem } from './codex-messages.ts';

export const delivered: SteerResult = { delivered: true };
export const idle: SteerResult = { delivered: false, reason: 'idle' };

export function refused(error: unknown) {
    const result: SteerResult = { delivered: false, error, reason: 'failed' };
    return result;
}

interface QueuedSteer {
    readonly placement: ReturnType<typeof Promise.withResolvers<boolean>>;
    readonly text: string;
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

    started({ clientId, type }: CodexItem) {
        if (type === 'userMessage' && clientId) {
            this.queued.get(clientId)?.placement.resolve(true);
            this.queued.delete(clientId);
        }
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
