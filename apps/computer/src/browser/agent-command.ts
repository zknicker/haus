import { createHash } from 'node:crypto';
import type { StreamedCommand } from '../invocations/stream-process.ts';
import { runtimeSearchPath } from '../runtime-discovery.ts';
import { SystemCdpProber } from './cdp-probe.ts';
import { filteredChrome } from './filtered-chrome.ts';
import { type BrowserService, getBrowserService } from './service.ts';
import { planBrowserInvocation, validateBrowserCommand, readTabList } from './tab-plan.ts';
const closeTabTimeoutMs = 5_000;

export interface AgentBrowserCommand {
    agentId: string;
    args: string[];
    browserRoot: string;
    cwd?: string;
    signal: AbortSignal;
}

export function agentBrowserSession(browserRoot: string, agentId: string) {
    const hash = createHash('sha256').update(`${browserRoot}:${agentId}`).digest('hex');
    return `haus-${hash.slice(0, 20)}`;
}

export async function runAgentBrowserCommand<Result extends { outcome: string; exitCode?: number }>(
    command: AgentBrowserCommand,
    run: (process: StreamedCommand) => Promise<Result>
) {
    validateBrowserCommand(command.args);
    const service = getBrowserService();
    if (!service || service.root !== command.browserRoot) {
        throw new Error(
            'Browser is disabled or unavailable. Configure it in this Computer’s settings.'
        );
    }
    const session = agentBrowserSession(command.browserRoot, command.agentId);
    return await service.commandQueue.run(async () => {
        command.signal.throwIfAborted();
        if (
            getBrowserService() !== service ||
            (await service.observer.status()).state !== 'healthy'
        ) {
            throw new Error(
                'The selected browser is unavailable. Refresh its Computer settings and try again.'
            );
        }
        const executable = Bun.which('agent-browser', { PATH: runtimeSearchPath() });
        if (!executable) {
            throw new Error('Install agent-browser on this Computer to use Browser commands.');
        }
        const { webSocketDebuggerUrl } = await new SystemCdpProber().attachment(
            service.contract.userDataDir
        );
        const blocked = service.blockedDomains;
        if (!blocked || getBrowserService() !== service) {
            throw new Error('Browser site restrictions unavailable.');
        }
        if (blocked.length) {
            const plan = await prepareFiltered(
                service,
                session,
                webSocketDebuggerUrl,
                blocked,
                command.args
            );
            if (plan.result) {
                return plan.result;
            }
            return run({
                args: plan.args,
                env: { AGENT_BROWSER_IDLE_TIMEOUT_MS: String(5 * 60 * 1000) },
                executable,
                signal: command.signal,
                ...(command.cwd ? { cwd: command.cwd } : {}),
            });
        }
        const baseArgs = ['--session', session, '--cdp', webSocketDebuggerUrl];
        const owned = service.ownedTabs.get(session) ?? [];
        const prepare = (args: readonly string[]) =>
            runPreamble(executable, [...baseArgs, ...args], command.cwd, command.signal);
        const inspect =
            owned.length &&
            !(command.args[0] === 'tab' && ['new', 'list'].includes(command.args[1] ?? 'list'));
        const live = inspect ? readTabList(await prepare(['--json', 'tab', 'list'])) : [];
        const plan = planBrowserInvocation(command.args, owned, live);
        if (plan.preambleArgs) {
            await prepare(plan.preambleArgs);
            service.ownedTabs.set(session, plan.nextTabs);
        }
        if (service.blockedDomains !== blocked || getBrowserService() !== service) {
            throw new Error('Browser site restrictions changed.');
        }
        const result = await run({
            args: [...baseArgs, ...plan.runArgs],
            ...(command.cwd ? { cwd: command.cwd } : {}),
            executable,
            signal: command.signal,
        });
        if (result.outcome === 'completed' && !result.exitCode) {
            service.ownedTabs.set(session, plan.nextTabs);
        }
        return result;
    });
}

export async function closeAgentBrowserSession(input: { agentId: string; browserRoot: string }) {
    const service = getBrowserService();
    if (!service || service.root !== input.browserRoot) {
        return;
    }
    const session = agentBrowserSession(input.browserRoot, input.agentId);

    return closeSession(service, session);
}

export function applyBrowserPolicy(root: string, domains: readonly string[] | null) {
    const service = getBrowserService();
    if (
        !service ||
        service.root !== root ||
        JSON.stringify(service.blockedDomains) === JSON.stringify(domains)
    ) {
        return;
    }
    service.blockedDomains = domains;
    for (const chrome of service.filtered.values()) {
        chrome.close();
    }
    service.filtered.clear();
    if (!domains?.length && domains !== null) {
        return;
    }
    void service.commandQueue.run(async () => {
        for (const session of service.ownedTabs.keys()) {
            try {
                await closeTabs(service, session);
            } catch (error) {
                console.error('Could not close Agent tabs after a browser policy change.', error);
            }
        }
    });
}

async function closeSession(service: BrowserService, session: string) {
    try {
        await service.commandQueue.run(async () => {
            service.filtered.get(session)?.close();
            service.filtered.delete(session);
            await closeTabs(service, session);
        });
    } catch {
        return;
    }
}

async function closeTabs(service: BrowserService, session: string) {
    const labels = service.ownedTabs.get(session);
    service.ownedTabs.delete(session);
    if (!labels?.length) {
        return;
    }
    if (getBrowserService() !== service || (await service.observer.status()).state !== 'healthy') {
        return;
    }
    const executable = Bun.which('agent-browser', { PATH: runtimeSearchPath() });
    if (!executable) {
        return;
    }
    const { webSocketDebuggerUrl } = await new SystemCdpProber().attachment(
        service.contract.userDataDir
    );
    for (const label of labels) {
        const child = Bun.spawn(
            [
                executable,
                '--session',
                session,
                '--cdp',
                webSocketDebuggerUrl,
                'tab',
                'close',
                label,
            ],
            {
                signal: AbortSignal.timeout(closeTabTimeoutMs),
                stderr: 'ignore',
                stdout: 'ignore',
            }
        );
        await child.exited;
    }
}

export async function runPreamble(
    executable: string,
    args: readonly string[],
    cwd: string | undefined,
    signal: AbortSignal
) {
    const child = Bun.spawn([executable, ...args], {
        ...(cwd ? { cwd } : {}),
        signal,
        stderr: 'pipe',
        stdout: 'pipe',
    });
    const [exitCode, stderr, stdout] = await Promise.all([
        child.exited,
        new Response(child.stderr).text(),
        new Response(child.stdout).text(),
    ]);
    signal.throwIfAborted();
    if (exitCode !== 0) {
        const detail = stderr.trim();
        throw new Error(
            detail
                ? `Could not select this Agent’s tab. Open a new tab before retrying: ${detail}`
                : 'Could not select this Agent’s tab. Open a new tab before retrying.'
        );
    }
    return stdout;
}

async function prepareFiltered(
    service: BrowserService,
    session: string,
    webSocketDebuggerUrl: string,
    blocked: readonly string[],
    args: string[]
) {
    const current = service.filtered.get(session);
    let chrome = current;
    if (!chrome?.alive() || chrome.endpoint !== webSocketDebuggerUrl) {
        current?.close();
        chrome = await filteredChrome(webSocketDebuggerUrl, blocked);
        if (service.blockedDomains !== blocked || getBrowserService() !== service) {
            chrome.close();
            throw new Error('Browser site restrictions changed.');
        }
        service.filtered.set(session, chrome);
    }
    return chrome.prepare(args);
}
