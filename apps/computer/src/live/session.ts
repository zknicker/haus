import {
    type DevServer,
    liveCommandSchema,
    type LiveCommand,
    type LiveEvent,
    type LiveResult,
    type LiveSize,
    type LiveView,
} from '@haus/api';
import { streamPage } from './browser.ts';
import { screenControl } from './control.ts';
import { startDesktop, DesktopSetupError } from './desktop.ts';
import { devServerPage } from './dev-server-page.ts';
import { agentPage } from './page.ts';
import type { ScreenSource, ScreenHost } from './source.ts';

interface Attach {
    serverId: string;
    browserRoot: string;
    ownsDevServer: (server: DevServer) => Promise<boolean>;
    send: (result: LiveResult) => boolean;
}
let active: {
    id: string;
    serverId: string;
    stop: () => void;
    command: (action: LiveCommand['action']) => void;
} | null = null;

export function disconnectScreen(serverId: string) {
    if (active?.serverId === serverId) {
        active.stop();
    }
}

export function handleLiveCommand(raw: unknown, context: Attach) {
    const parsed = liveCommandSchema.safeParse(raw);
    if (!parsed.success) {
        return;
    }
    const { id, action } = parsed.data;
    if (action.kind === 'open') {
        if (active) {
            context.send({
                type: 'live-result',
                id,
                event: { kind: 'error', message: 'This Computer already has a viewer.' },
            });
            return;
        }
        active = openScreen(id, action.view, context);
    } else if (active?.id === id && active.serverId === context.serverId) {
        active.command(action);
    }
}

function openScreen(id: string, view: LiveView, context: Attach) {
    const { serverId } = context;
    const isOwnTab = view.surface === 'dev-server';
    const controller = new AbortController();
    let source: ScreenSource | undefined;
    let hasFrame = false;
    let sizeBeforeReady: LiveSize | undefined;
    let lastSeen = Date.now();
    const timer = setInterval(() => {
        if (Date.now() - lastSeen > 15_000 || (!hasFrame && Date.now() - started > 15_000)) {
            fail('Live view timed out. Reopen it to try again.');
        } else if (source && !source.valid()) {
            fail('The active tab or screen changed. Reopen Live to follow the Agent.');
        }
    }, 1000);
    const started = Date.now();
    function send(event: LiveEvent) {
        if (controller.signal.aborted) {
            return;
        }
        if (!context.send({ type: 'live-result', id, event })) {
            if (event.kind === 'frame') {
                context.send({
                    type: 'live-result',
                    id,
                    event: {
                        kind: 'error',
                        message: 'The stream fell behind. Reopen Live to reconnect.',
                    },
                });
            }
            stop();
        }
    }
    function stop() {
        if (controller.signal.aborted) {
            return;
        }
        clearInterval(timer);
        if (screenControl.owns(id) && source?.valid()) {
            try {
                source.input({ kind: 'release' });
                source.restore?.();
            } catch {
                source = undefined;
            }
        }
        screenControl.release(id, 'disconnect');
        controller.abort();
        if (active?.id === id) {
            active = null;
        }
    }
    function fail(message: string) {
        send({ kind: 'error', message });
        stop();
    }
    const host: ScreenHost = {
        signal: controller.signal,
        fail,
        frame(frame) {
            if (frame.data.length > 4_000_000) {
                fail('The screen is too large to stream.');
                return;
            }
            if (isOwnTab && !hasFrame) {
                send({ kind: 'control', active: true });
            }
            hasFrame = true;
            send(frame);
        },
    };
    const pending = startView(host, view, context);
    void pending
        .then((ready: ScreenSource) => {
            source = ready;
            if (sizeBeforeReady) {
                ready.resize?.(sizeBeforeReady);
            }
        })
        .catch((error: unknown) => {
            if (error instanceof DesktopSetupError) {
                fail(error.message);
                return;
            }
            fail(startFailureText(view));
        });
    function resize(size: LiveSize) {
        if (isOwnTab && !source) {
            sizeBeforeReady = size;
        } else if (isOwnTab || screenControl.owns(id)) {
            source?.resize?.(size);
        }
    }
    function command(action: LiveCommand['action']) {
        lastSeen = Date.now();
        if (action.kind === 'close') {
            stop();
            return;
        }
        if (action.kind === 'keepalive') {
            return;
        }
        if (action.kind === 'resize') {
            resize(action);
            return;
        }
        if (!source || !hasFrame || !source.valid()) {
            fail('The screen is unavailable.');
            return;
        }
        try {
            if (isOwnTab) {
                if (action.kind === 'input') {
                    source.input(action.event);
                }
            } else if (action.kind === 'take') {
                if (screenControl.owns(id) || screenControl.take(id, serverId, view.agentId)) {
                    send({ kind: 'control', active: true });
                } else {
                    fail('An Agent is finishing an action. Try again when it stops.');
                }
            } else if (screenControl.owns(id)) {
                if (action.kind === 'return' || action.kind === 'switch') {
                    source.input({ kind: 'release' });
                    source.restore?.();
                    screenControl.release(id, action.kind);
                    send({ kind: 'control', active: false });
                } else if (action.kind === 'input') {
                    source.input(action.event);
                }
            }
        } catch {
            fail('Could not send input. Reopen Live to try again.');
        }
    }
    return { id, serverId, stop, command };
}

async function startView(host: ScreenHost, view: LiveView, context: Attach) {
    if (view.surface === 'dev-server') {
        const { agentId, port, size } = view;
        if (!(await context.ownsDevServer({ agentId, port }))) {
            throw new Error('Not running');
        }
        return streamPage(
            host,
            await devServerPage(context.browserRoot, { port, size }, host.signal),
            `The page on localhost:${port} closed. Open it again.`
        );
    }
    if (view.surface === 'desktop') {
        return await startDesktop(host);
    }
    return streamPage(
        host,
        await agentPage(context.browserRoot, view.agentId, host.signal),
        'The browser tab changed or closed. Reopen Live to follow the Agent.'
    );
}

function startFailureText(view: LiveView) {
    if (view.surface === 'dev-server') {
        return `Check that localhost:${view.port} is still running and that Chrome is open on the Mac, then try again.`;
    }
    return view.surface === 'browser'
        ? 'Open a website in this Agent’s Chrome tab before viewing it.'
        : 'Check the display and permissions on the Mac, then try again.';
}
