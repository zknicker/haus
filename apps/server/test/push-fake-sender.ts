import type { PushOutcome, PushRequest, PushSender } from '../src/push/push-sender.ts';

export class FakePushSender implements PushSender {
    readonly outcomes = new Map<string, PushOutcome>();
    readonly sent: PushRequest[] = [];

    close() {
        return Promise.resolve();
    }

    send(request: PushRequest) {
        this.sent.push(request);
        return Promise.resolve(this.outcomes.get(request.device.token) ?? { kind: 'delivered' });
    }

    async sentFor(messageId: string, expected: number) {
        const deadline = Date.now() + 5000;
        while (this.matching(messageId).length < expected && Date.now() < deadline) {
            await Bun.sleep(20);
        }
        await Bun.sleep(150);
        return this.matching(messageId);
    }

    private matching(messageId: string) {
        return this.sent.filter((request) => request.collapseId === messageId);
    }
}

export function deviceToken(seed: string) {
    return seed.repeat(64).slice(0, 64);
}
