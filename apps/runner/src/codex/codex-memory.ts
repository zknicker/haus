import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

export function residentBytes(pid: number) {
    try {
        const kilobytes =
            process.platform === 'linux'
                ? /^VmRSS:\s+(\d+)/mu.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))?.[1]
                : spawnSync('ps', ['-o', 'rss=', '-p', String(pid)], { encoding: 'utf8' }).stdout;
        return Number(kilobytes ?? 0) * 1024;
    } catch {
        return 0;
    }
}
