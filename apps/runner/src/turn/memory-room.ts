import { existsSync, readFileSync } from 'node:fs';

const roomForOneProcess = 512 * 1024 * 1024;
const group = '/sys/fs/cgroup';

export interface IdleProcesses {
    closeOldest(): Promise<unknown>;
    oldestParkedAt(): number | null;
}

export type MemoryRoom = ReturnType<typeof createMemoryRoom>;

export function createMemoryRoom(freeBytes = containerFreeBytes) {
    const pools: IdleProcesses[] = [];
    const longestIdle = () =>
        pools
            .flatMap((pool) => {
                const parkedAt = pool.oldestParkedAt();
                return parkedAt === null ? [] : [{ parkedAt, pool }];
            })
            .toSorted((a, b) => a.parkedAt - b.parkedAt)[0]?.pool;
    return {
        join(pool: IdleProcesses) {
            pools.push(pool);
        },
        async make() {
            while (freeBytes() < roomForOneProcess) {
                const idle = longestIdle();
                if (!idle) {
                    return;
                }
                await idle.closeOldest();
            }
        },
    };
}

function containerFreeBytes() {
    if (!existsSync(`${group}/memory.max`)) {
        return Number.POSITIVE_INFINITY;
    }
    const limit = Number(readFileSync(`${group}/memory.max`, 'utf8'));
    const used = Number(readFileSync(`${group}/memory.current`, 'utf8'));
    const stat = readFileSync(`${group}/memory.stat`, 'utf8');
    const reclaimable = Number(/^inactive_file (\d+)$/mu.exec(stat)?.[1] ?? 0);
    return Number.isNaN(limit) ? Number.POSITIVE_INFINITY : limit - used + reclaimable;
}
