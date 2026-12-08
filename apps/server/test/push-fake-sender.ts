import type { PushOutcome, PushRequest, PushSender } from '../src/push/push-sender.ts';
import type { HausServerHarness } from './haus-server-harness.ts';

export class FakePushSender implements PushSender {
    readonly outcomes = new Map<string, PushOutcome>();
    readonly sent: PushRequest[] = [];
    private readonly arrivals = new Set<() => void>();

    close() {
        return Promise.resolve();
    }

    send(request: PushRequest) {
        this.sent.push(request);
        for (const check of this.arrivals) {
            check();
        }
        return Promise.resolve(
            this.outcomes.get(request.device.token) ?? ({ kind: 'delivered' } satisfies PushOutcome)
        );
    }

    sentFor(messageId: string, count: number) {
        return new Promise<PushRequest[]>((resolve) => {
            const check = () => {
                const matching = this.matching(messageId);
                if (matching.length >= count) {
                    this.arrivals.delete(check);
                    resolve(matching);
                }
            };
            this.arrivals.add(check);
            check();
        });
    }

    async settledFor(harness: Pick<HausServerHarness, 'restart'>, messageId: string) {
        await harness.restart();
        return this.matching(messageId);
    }

    private matching(messageId: string) {
        return this.sent.filter((request) => request.collapseId === messageId);
    }
}

export function deviceToken(seed: string) {
    return seed.repeat(64).slice(0, 64);
}
