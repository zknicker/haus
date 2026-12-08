import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRunThoughts } from '../thoughts/run-thoughts.ts';
import { observeTurn, turnNoProgress } from './observe-turn.ts';
import { type NoticeReceipt, readPendingNotice, writePendingNotice } from './pending-notice.ts';
import { createRunActivity } from './run-activity.ts';
import type { RuntimeTurn, SteerResult } from './runtime-driver.ts';
import type { TurnEvent } from './turn-event.ts';
import { openTurnNotices } from './turn-notices.ts';

export const receipt: NoticeReceipt = { runId: 'run_1', workIds: ['msg_1'] };

export async function noticeRig(turn: RuntimeTurn & { steer(text: string): Promise<SteerResult> }) {
    const runtimeDir = await mkdtemp(join(tmpdir(), 'haus-notice-rig-'));
    const acks: NoticeReceipt[] = [];
    const notices = openTurnNotices({
        onDelivered: (delivered) => acks.push(delivered),
        primaryNotice: null,
        runtimeDir,
        session: { steer: (text) => turn.steer(text) },
    });
    const seen: TurnEvent[] = [];
    const waiters: { matches(event: TurnEvent): boolean; resolve(): void }[] = [];
    async function* tapped() {
        for await (const event of turn.events) {
            yield event;
            seen.push(event);
            for (const waiter of waiters.filter((entry) => entry.matches(event))) {
                waiters.splice(waiters.indexOf(waiter), 1);
                waiter.resolve();
            }
        }
    }
    const observed = observeTurn(tapped(), {
        activity: createRunActivity({
            agentId: 'agt_1',
            now: () => 0,
            runId: 'run_1',
            send: () => undefined,
        }),
        gate: notices.gate,
        noProgress: turnNoProgress,
        onNoProgress: () => undefined,
        thoughts: createRunThoughts({
            agentId: 'agt_1',
            knownSecrets: [],
            runId: 'run_1',
            send: () => undefined,
        }),
    });
    return {
        acks,
        async finish() {
            const observation = await observed;
            await turn.settle();
            const returned = await notices.returnUnconsumed(turn);
            const pending = await readPendingNotice(runtimeDir);
            await rm(runtimeDir, { force: true, recursive: true });
            return { observation, pending, returned };
        },
        async notify(notice: string) {
            await writePendingNotice(runtimeDir, { notice, receipt });
            return { accepted: notices.deliver(notice, receipt) };
        },
        seen,
        until(type: TurnEvent['type']) {
            const { promise, resolve } = Promise.withResolvers<void>();
            if (seen.some((event) => event.type === type)) {
                resolve();
            } else {
                waiters.push({ matches: (event) => event.type === type, resolve });
            }
            return promise;
        },
    };
}
