import { test, expect } from 'bun:test';
import { makeDaemonRuntime } from '../daemon-runtime.ts';
import { textResult } from '../invocations/operation.ts';
import { connectHeadlessChrome } from '../live/dev-server-page.fixture.ts';
import { agentPage } from '../live/page.ts';
import { applyBrowserPolicy, runAgentBrowserCommand } from './agent-command.ts';
import { detectChromeApplications } from './chrome-detection.ts';
import { disconnectBrowserService } from './service.ts';

const applications = await detectChromeApplications();
test.each(Bun.which('agent-browser') ? applications.slice(0, 1) : [])(
    'Agent tabs and handoff share a Chrome context that filters redirects, popups and background requests',
    async (application) => {
        const runtime = makeDaemonRuntime();
        const chrome = await connectHeadlessChrome(application, 1, runtime);
        const { browserRoot } = chrome;
        const hits: string[] = [];
        using site = Bun.serve({
            hostname: '127.0.0.1',
            port: 0,
            fetch(req) {
                const url = new URL(req.url);
                hits.push(url.hostname + url.pathname);
                if (url.pathname === '/redirect') {
                    return Response.redirect('http://localhost:' + url.port + '/blocked');
                }
                return new Response('<title>Accessible</title><button>Click</button>', {
                    headers: { 'content-type': 'text/html' },
                });
            },
        });
        const origin = 'http://127.0.0.1:' + site.port;
        const target = 'localhost:' + site.port;
        const agentId = 'test';
        const controller = new AbortController();
        const { signal } = controller;
        const run = (...args: string[]) =>
            runAgentBrowserCommand({ agentId, browserRoot, args, signal }, async (cmd) => {
                const child = Bun.spawn([cmd.executable, ...cmd.args], {
                    env: { ...process.env, ...cmd.env, AGENT_BROWSER_IDLE_TIMEOUT_MS: '5000' },
                    stdout: 'pipe',
                    stderr: 'pipe',
                    signal,
                });
                const [stdout, stderr, exitCode] = await Promise.all([
                    new Response(child.stdout).text(),
                    new Response(child.stderr).text(),
                    child.exited,
                ]);
                return textResult('completed', stdout + stderr, { exitCode, truncated: false });
            });
        try {
            applyBrowserPolicy(browserRoot, ['localhost']);
            expect(
                (await run('tab', 'new', '--label', 'one', origin + '/first')).output.text
            ).toContain('Accessible');
            const page = await agentPage(browserRoot, agentId, signal);
            expect(page.origin).toBe(origin);
            expect(page.valid()).toBe(true);
            expect(
                (
                    await run(
                        'eval',
                        `new Image().src="http://${target}/image"; window.open("http://${target}/popup"); new WebSocket("ws://${target}/socket"); fetch("/ok"); true`
                    )
                ).exitCode
            ).toBe(0);
            expect((await run('tab', 'new', origin + '/redirect')).exitCode).not.toBe(0);
            expect(page.valid()).toBe(false);
            expect((await run('tab', 'one')).output.text).toContain('/first');
            expect((await run('snapshot', '-i')).output.text).toContain('Click');
            expect(hits).toContain('127.0.0.1/redirect');
            expect(hits).toContain('127.0.0.1/ok');
            expect(hits.filter((hit) => hit.startsWith('localhost'))).toEqual([]);
            applyBrowserPolicy(browserRoot, []);
            expect(page.valid()).toBe(false);
            page.socket.close();
        } finally {
            controller.abort();
            await disconnectBrowserService();
            await chrome.close();
            await runtime.dispose();
        }
    }
);
