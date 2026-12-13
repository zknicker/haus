import { expect, test } from 'bun:test';
import { claimNotificationLeadership, type LockManagerApi } from './notification-leader.ts';

function webLocks() {
    const queues = new Map<string, Array<() => void>>();
    const held = new Set<string>();
    let grantWaiters: (() => void)[] = [];
    const grantNext = (name: string) => {
        const next = queues.get(name)?.shift();
        if (next) {
            next();
        } else {
            held.delete(name);
        }
    };
    const locks: LockManagerApi = {
        request: (name, { signal }, callback) =>
            new Promise((resolve, reject) => {
                const run = () => {
                    held.add(name);
                    const granted = callback();
                    for (const notify of grantWaiters) {
                        notify();
                    }
                    grantWaiters = [];
                    granted.then(() => {
                        grantNext(name);
                        resolve(undefined);
                    });
                };
                if (!held.has(name)) {
                    run();
                    return;
                }
                const queue = queues.get(name) ?? [];
                queue.push(run);
                queues.set(name, queue);
                signal.addEventListener('abort', () => {
                    const index = queue.indexOf(run);
                    if (index >= 0) {
                        queue.splice(index, 1);
                        reject(new DOMException('Aborted', 'AbortError'));
                    }
                });
            }),
    };
    const nextGrant = () => new Promise<void>((resolve) => grantWaiters.push(resolve));
    return { locks, nextGrant };
}

test('one tab leads per Server and the next waiting tab takes over when it leaves', async () => {
    const { locks, nextGrant } = webLocks();
    const first = claimNotificationLeadership('messages:srv_one', locks);
    const second = claimNotificationLeadership('messages:srv_one', locks);
    const otherServer = claimNotificationLeadership('messages:srv_two', locks);

    expect([first.isLeader(), second.isLeader(), otherServer.isLeader()]).toEqual([
        true,
        false,
        true,
    ]);

    const handedOver = nextGrant();
    first.release();
    await handedOver;
    expect([first.isLeader(), second.isLeader()]).toEqual([false, true]);

    const third = claimNotificationLeadership('messages:srv_one', locks);
    third.release();
    const freed = nextGrant();
    second.release();
    const fourth = claimNotificationLeadership('messages:srv_one', locks);
    await freed;
    expect([third.isLeader(), fourth.isLeader()]).toEqual([false, true]);
});

test('without Web Locks every tab leads', () => {
    expect(claimNotificationLeadership('messages:srv_one', undefined).isLeader()).toBe(true);
});
