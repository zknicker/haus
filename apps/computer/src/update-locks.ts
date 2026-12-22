import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export async function tryAcquirePidLock(lock: string) {
    await mkdir(dirname(lock), { mode: 0o700, recursive: true });
    for (;;) {
        try {
            await writeFile(lock, `${process.pid}\n`, { flag: 'wx', mode: 0o600 });
            return (async () => await rm(lock, { force: true })) satisfies
                | (() => Promise<void>)
                | null;
        } catch (cause) {
            if (!(cause instanceof Error && 'code' in cause && cause.code === 'EEXIST')) {
                throw cause;
            }
            if (!(await removeDeadLockFile(lock))) {
                return null;
            }
        }
    }
}

async function removeDeadLockFile(lock: string) {
    try {
        const pid = Number.parseInt(await readFile(lock, 'utf8'), 10);
        process.kill(pid, 0);
        return false;
    } catch (cause) {
        if (cause instanceof Error && 'code' in cause && cause.code === 'ENOENT') {
            return true;
        }
        await rm(lock, { force: true });
        return true;
    }
}
