import { readFile } from 'node:fs/promises';

const variable = 'HAUS_STARTED_BY';
const tag = new RegExp(`(?:^|[\\s\\0])${variable}=([A-Za-z0-9_-]+)(?=[\\s\\0]|$)`, 'gu');

export interface ProcessFacts {
    isAutomatedBrowser: boolean;
    startedBy: string | null;
}

export function startedByEnvironment(agentId: string) {
    return { [variable]: agentId };
}

export async function readProcessFacts(pids: readonly number[]) {
    const texts = process.platform === 'linux' ? await procTexts(pids) : await psTexts(pids);
    return new Map(
        [...texts].map(([pid, text]) => [
            pid,
            {
                isAutomatedBrowser: text.includes('--remote-debugging-'),
                startedBy: [...text.matchAll(tag)].at(-1)?.[1] ?? null,
            } satisfies ProcessFacts,
        ])
    );
}

async function psTexts(pids: readonly number[]) {
    const texts = new Map<number, string>();
    if (pids.length === 0) {
        return texts;
    }
    const child = Bun.spawn(['/bin/ps', '-E', '-ww', '-o', 'pid=,command=', '-p', pids.join(',')], {
        env: { LC_ALL: 'C' },
        stderr: 'ignore',
        stdin: 'ignore',
        stdout: 'pipe',
    });
    const [text] = await Promise.all([new Response(child.stdout).text(), child.exited]);
    for (const line of text.split('\n')) {
        const [, pid, rest] = /^\s*(\d+)\s(.*)$/u.exec(line) ?? [];
        if (pid && rest) {
            texts.set(Number(pid), rest);
        }
    }
    return texts;
}

async function procTexts(pids: readonly number[]) {
    const texts = new Map<number, string>();
    await Promise.all(
        pids.map(async (pid) => {
            const [command, environment] = await Promise.all(
                ['cmdline', 'environ'].map((file) =>
                    readFile(`/proc/${pid}/${file}`, 'utf8').catch(() => '')
                )
            );
            texts.set(pid, `${command}\0${environment}`);
        })
    );
    return texts;
}
