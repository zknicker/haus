import { liveCommandSchema, type LiveCommand, type LiveEvent, type LiveResult } from '@haus/api';
import { startBrowser } from './browser.ts';
import { screenControl } from './control.ts';
import { startDesktop, installRelay } from './desktop.ts';
import type { ScreenSource, ScreenHost } from './source.ts';

type Open = Extract<LiveCommand['action'], { kind: 'open' }>;
interface Attach {
    serverId: string;
    browserRoot: string;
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
        active = openScreen(id, action, context);
    } else if (active?.id === id && active.serverId === context.serverId) {
        active.command(action);
    }
}

function openScreen(id: string, open: Open, context: Attach) {
    const { serverId } = context;
    const controller = new AbortController();
    let source: ScreenSource | undefined;
    let hasFrame = false;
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
            } catch {
                source = undefined;
            }
        }
        screenControl.release(id, serverId, open.agentId, 'disconnect');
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
            hasFrame = true;
            send(frame);
        },
    };
    const pending =
        open.surface === 'browser'
            ? startBrowser(host, context.browserRoot, open.agentId)
            : startDesktop(host);
    void pending
        .then((ready) => {
            source = ready;
        })
        .catch((error: unknown) => {
            if (error instanceof Error && error.message === installRelay) {
                fail(installRelay);
                return;
            }
            fail(
                open.surface === 'browser'
                    ? 'Open a website in this Agent’s Chrome tab before viewing it.'
                    : 'Check the display and permissions on the Mac, then try again.'
            );
        });
    function command(action: LiveCommand['action']) {
        lastSeen = Date.now();
        if (action.kind === 'close') {
            stop();
            return;
        }
        if (action.kind === 'keepalive') {
            return;
        }
        if (!source || !hasFrame || !source.valid()) {
            fail('The screen is unavailable.');
            return;
        }
        try {
            if (action.kind === 'take') {
                if (screenControl.owns(id) || screenControl.take(id, serverId, open.agentId)) {
                    send({ kind: 'control', active: true });
                } else {
                    fail('An Agent is finishing an action. Try again when it stops.');
                }
            } else if (screenControl.owns(id)) {
                if (action.kind === 'return' || action.kind === 'switch') {
                    source.input({ kind: 'release' });
                    screenControl.release(id, serverId, open.agentId, action.kind);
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
