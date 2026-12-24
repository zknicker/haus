const pageTimeoutMs = 3000;
const lsofPath = '/usr/sbin:/usr/bin:/sbin:/bin:/usr/local/bin:/opt/homebrew/bin';

export interface Listener {
    pid: number;
    port: number;
}

export async function listListeners() {
    const found = new Map<string, Listener>();
    let pid = 0;
    for (const line of (await lsof('-nP', '-iTCP', '-sTCP:LISTEN', '-F', 'pn')).split('\n')) {
        if (line.startsWith('p')) {
            pid = Number(line.slice(1));
        }
        const port = Number(/^n.+:(\d+)$/u.exec(line)?.[1]);
        if (port > 0) {
            found.set(`${pid}:${port}`, { pid, port });
        }
    }
    return [...found.values()];
}

export async function answersWithPage(port: number) {
    try {
        const response = await fetch(`http://localhost:${port}/`, {
            headers: { accept: 'text/html' },
            redirect: 'manual',
            signal: AbortSignal.timeout(pageTimeoutMs),
        });
        await response.body?.cancel();
        const redirects = response.status >= 300 && response.status < 400;
        const isHtml = (response.headers.get('content-type') ?? '').includes('text/html');
        return redirects || (isHtml && response.status !== 400);
    } catch {
        return false;
    }
}

async function lsof(...args: string[]) {
    const executable = Bun.which('lsof', { PATH: lsofPath });
    if (executable === null) {
        return '';
    }
    const child = Bun.spawn([executable, ...args], {
        env: { LC_ALL: 'C' },
        killSignal: 'SIGKILL',
        stderr: 'ignore',
        stdin: 'ignore',
        stdout: 'pipe',
        timeout: 10_000,
    });
    const [text] = await Promise.all([new Response(child.stdout).text(), child.exited]);
    return text;
}
