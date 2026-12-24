import { mkdtemp, rm, watch } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { LiveAction, LiveEvent, LiveSize } from '@haus/api';
import { readDevToolsActivePort } from '../browser/cdp-probe.ts';
import { reconcileBrowserService } from '../browser/service.ts';
import type { ChromeApplication } from '../browser/types.ts';
import type { DaemonRuntime } from '../daemon-runtime.ts';
import { handleLiveCommand } from './session.ts';

type Frame = Extract<LiveEvent, { kind: 'frame' }>;

interface PageReport {
    height: number;
    kind: 'click' | 'load' | 'resize';
    ratio: number;
    width: number;
    x?: number;
    y?: number;
}

const page = `<!doctype html><style>body{margin:0;height:100vh}</style><h1>A page</h1><script>
    const tell = (kind, event) => fetch('/tell', { method: 'POST', body: JSON.stringify({
        kind, height: innerHeight, ratio: devicePixelRatio, width: innerWidth,
        x: event.clientX, y: event.clientY,
    }) });
    for (const kind of ['click', 'load', 'resize']) addEventListener(kind, (event) => tell(kind, event));
</script>`;

export async function connectHeadlessChrome(
    application: ChromeApplication,
    displayScale: number,
    runtime: DaemonRuntime
) {
    const profile = await mkdtemp(join(tmpdir(), 'haus-live-page-'));
    const written = watch(profile);
    const child = Bun.spawn(
        [
            application.executablePath,
            '--headless=new',
            '--remote-debugging-port=0',
            '--no-first-run',
            '--use-mock-keychain',
            `--force-device-scale-factor=${displayScale}`,
            `--user-data-dir=${profile}`,
        ],
        { stderr: 'ignore', stdin: 'ignore', stdout: 'ignore' }
    );
    for await (const _change of written) {
        if (readDevToolsActivePort(profile)) {
            break;
        }
    }
    const connection = { applicationPath: application.path, userDataDir: profile };
    await reconcileBrowserService(
        profile,
        () => Promise.resolve({ connection, enabled: true }),
        runtime
    );
    return {
        browserRoot: profile,
        close: async () => {
            child.kill();
            await child.exited;
            await rm(profile, { force: true, recursive: true });
        },
    };
}

export function viewDevServer(browserRoot: string, size?: LiveSize) {
    const events: LiveEvent[] = [];
    const reports: PageReport[] = [];
    let changed = Promise.withResolvers<void>();
    const note = () => {
        changed.resolve();
        changed = Promise.withResolvers<void>();
    };
    const server = Bun.serve({
        fetch: async (request) => {
            if (new URL(request.url).pathname === '/tell') {
                reports.push((await request.json()) as PageReport);
                note();
                return new Response(null, { status: 204 });
            }
            return new Response(page, { headers: { 'content-type': 'text/html' } });
        },
        port: 0,
    });
    const id = `live_${crypto.randomUUID()}`;
    const act = (action: LiveAction | { kind: 'close' } | { kind: 'open'; view: unknown }) =>
        handleLiveCommand(
            { action, id, type: 'live-command' },
            {
                browserRoot,
                ownsDevServer: () => Promise.resolve(true),
                send: ({ event }) => {
                    events.push(event);
                    note();
                    return true;
                },
                serverId: 'srv_1',
            }
        );
    act({
        kind: 'open',
        view: { agentId: 'agt_1', port: server.port, size, surface: 'dev-server' },
    });
    const until = async <Found>(find: () => Found | undefined) => {
        for (;;) {
            const next = changed.promise;
            const found = find();
            if (found !== undefined) {
                return found;
            }
            const failure = events.find((event) => event.kind === 'error');
            if (failure) {
                throw new Error(failure.message);
            }
            await next;
        }
    };
    const frames = () => events.filter((event): event is Frame => event.kind === 'frame');
    return {
        act,
        [Symbol.asyncDispose]: async () => {
            act({ kind: 'close' });
            await server.stop(true);
        },
        events,
        frame: (size?: { height: number; width: number }) =>
            until(() =>
                frames().find(
                    ({ height, width }) => !size || (size.height === height && size.width === width)
                )
            ),
        report: (width: number, kind?: PageReport['kind']) =>
            until(() =>
                reports.find(
                    (report) => report.width === width && (kind ?? report.kind) === report.kind
                )
            ),
        reports,
    };
}
