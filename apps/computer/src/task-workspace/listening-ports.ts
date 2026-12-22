const probeTimeoutMs = 1500;
const lsofPath = '/usr/sbin:/usr/bin:/sbin:/bin:/usr/local/bin:/opt/homebrew/bin';

export interface Listener {
    host: string;
    pid: number;
    port: number;
}

export async function listenersOf(pids: readonly number[]) {
    return pids.length === 0 ? [] : listenersIn(await lsof('-a', '-p', pids.join(','), ...tcp));
}

export async function listeningPorts() {
    return new Set(listenersIn(await lsof(...tcp)).map(({ port }) => port));
}

export async function portListener(port: number) {
    const text = await lsof('-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-F', 'pc');
    const pid = Number(/^p(\d+)$/mu.exec(text)?.[1]);
    const command = /^c(.+)$/mu.exec(text)?.[1]?.trim();
    return pid > 0 && command ? { command: command.slice(0, 200), pid } : null;
}

export async function workingFolderOf(pid: number) {
    return /^n(\/.*)$/mu.exec(await lsof('-a', '-p', String(pid), '-d', 'cwd', '-F', 'n'))?.[1];
}

export async function appListener(
    listeners: readonly Listener[],
    wanted: { declared: number | null; portBase: number }
) {
    const { declared, portBase } = wanted;
    if (listeners.some(({ port }) => port === portBase)) {
        return portBase;
    }
    const rank = ({ port }: Listener) => {
        if (port > portBase && port < portBase + 10) {
            return port - portBase;
        }
        return port === declared ? 10 : port;
    };
    for (const listener of [...listeners].sort((a, b) => rank(a) - rank(b))) {
        if (await answersHtml(listener)) {
            return listener.port;
        }
    }
    return null;
}

const tcp = ['-nP', '-iTCP', '-sTCP:LISTEN', '-F', 'pn'];

async function answersHtml({ host, port }: Listener) {
    const address = host === '*' || host === '0.0.0.0' ? '127.0.0.1' : host;
    try {
        const response = await fetch(`http://${address}:${port}/`, {
            headers: { accept: 'text/html' },
            redirect: 'manual',
            signal: AbortSignal.timeout(probeTimeoutMs),
        });
        await response.body?.cancel();
        const redirects = response.status >= 300 && response.status < 400;
        return redirects || (response.headers.get('content-type') ?? '').includes('text/html');
    } catch {
        return false;
    }
}

function listenersIn(text: string) {
    const found = new Map<number, Listener>();
    let pid = 0;
    for (const line of text.split('\n')) {
        if (line.startsWith('p')) {
            pid = Number(line.slice(1));
        }
        const [, host, port] = /^n(.+):(\d+)$/u.exec(line) ?? [];
        if (host && port && !found.has(Number(port))) {
            found.set(Number(port), { host, pid, port: Number(port) });
        }
    }
    return [...found.values()];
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
