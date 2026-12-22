import { randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import type { LiveInput, ScreenRefusal } from '@haus/api';
import {
    encodeAck,
    encodeInput,
    HID_KEYS,
    type InputEvent,
    parseMessage,
    socketTarget,
    streamPath,
    textEvents,
} from 'screen-relay/protocol';
import { prepareScreen } from '../desktop/desktop-preflight.ts';
import { liveSetup, relayEnginePath } from './setup.ts';
import type { ScreenHost, ScreenSource } from './source.ts';

export class DesktopSetupError extends Error {}

const screenMessages: Record<ScreenRefusal, string> = {
    locked: 'This Mac is locked. Unlock it on the Mac or through Screen Sharing, then try again.',
    'no-session': 'Sign in on this Mac, then try again.',
    'switched-out': 'Switch to the Mac user running Haus Computer, then try again.',
};
function localPort() {
    return new Promise<number>((resolve, reject) => {
        const socket = createServer();
        socket.once('error', reject);
        socket.listen(0, '127.0.0.1', () => {
            const address = socket.address();
            socket.close(() => {
                if (address && typeof address === 'object') {
                    resolve(address.port);
                } else {
                    reject(new Error('Missing port'));
                }
            });
        });
    });
}
export async function relayArguments(dir: string, token: string, port: number) {
    const file = join(dir, 'token');
    const viewer = join(dir, 'viewer');
    await mkdir(viewer, { mode: 0o700 });
    // WARNING: Screen Relay requires both files even for a socket-only viewer. Keep the token outside the served directory.
    await Promise.all([
        writeFile(file, token, { mode: 0o600 }),
        writeFile(join(viewer, 'index.html'), ''),
        writeFile(join(viewer, 'viewer.js'), ''),
    ]);
    return [
        '--backend',
        'macos',
        '--bind',
        '127.0.0.1',
        '--port',
        String(port),
        '--viewer-dir',
        viewer,
        '--token-file',
        file,
        '--fps',
        '20',
        '--audio-output',
        'off',
        '--mic',
        'off',
    ];
}

async function openEngine(host: ScreenHost, engine: string) {
    const port = await localPort();
    const token = randomBytes(32).toString('hex');
    const dir = await mkdtemp(join(tmpdir(), 'haus-screen-'));
    try {
        const args = await relayArguments(dir, token, port);
        host.signal.throwIfAborted();
        const child = Bun.spawn(['/usr/bin/caffeinate', '-du', engine, ...args], {
            stdin: 'ignore',
            stdout: 'ignore',
            stderr: 'ignore',
        });
        host.signal.addEventListener('abort', () => child.kill(), { once: true });
        void child.exited.then(() =>
            host.fail(
                'The display stream stopped. Check screen recording and Accessibility permissions on the Mac.'
            )
        );
        const target = socketTarget(new URL('http://127.0.0.1:' + port), streamPath(), token);
        for (let attempt = 0; attempt < 50; attempt++) {
            await delay(100, undefined, { signal: host.signal });
            const socket = await connectEngine(target, host);
            if (socket) {
                return socket;
            }
        }
        throw new Error('Engine not ready');
    } finally {
        void rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
}

function connectEngine(target: ReturnType<typeof socketTarget>, host: ScreenHost) {
    return new Promise<WebSocket | null>((resolve) => {
        const socket = new WebSocket(target.url.href, target.protocols);
        socket.binaryType = 'arraybuffer';
        const close = () => socket.close();
        host.signal.addEventListener('abort', close, { once: true });
        socket.addEventListener(
            'close',
            () => {
                host.signal.removeEventListener('abort', close);
                resolve(null);
            },
            { once: true }
        );
        socket.onerror = close;
        socket.onopen = () => resolve(socket);
    });
}

export async function startDesktop(host: ScreenHost) {
    if (liveSetup.status() !== 'installed') {
        throw new DesktopSetupError(
            'Finish setting up Live on this Mac to view the entire screen.'
        );
    }
    if (process.platform !== 'darwin') {
        throw new DesktopSetupError('Entire screen requires a Mac.');
    }
    const refusal = await prepareScreen(host.signal);
    if (refusal) {
        throw new DesktopSetupError(screenMessages[refusal]);
    }
    const socket = await openEngine(host, relayEnginePath());
    let generation = 0;
    let modifiers = 0;
    let buttons = 0;
    const fail = () => host.fail('The desktop stream was interrupted.');
    socket.onclose = fail;
    socket.onerror = fail;
    socket.onmessage = (event) => {
        try {
            const packet = parseMessage(event.data);
            if (packet.type !== 'frame') {
                return;
            }
            generation = packet.generation;
            host.frame({
                kind: 'frame',
                format: packet.keyframe ? 'key' : 'delta',
                width: packet.width,
                height: packet.height,
                data: Buffer.from(packet.data).toString('base64'),
            });
            socket.send(encodeAck(generation, packet.sequence));
        } catch {
            fail();
        }
    };
    return {
        valid: () => socket.readyState === 1,
        input(event) {
            for (const record of relayEvents(event)) {
                if ((record.type === 'keyDown' || record.type === 'keyUp') && record.key >= 224) {
                    modifiers =
                        record.type === 'keyDown'
                            ? modifiers | (1 << (record.key - 224))
                            : modifiers & ~(1 << (record.key - 224));
                }
                if (
                    record.type === 'buttonDown' ||
                    record.type === 'buttonUp' ||
                    record.type === 'pointerMove'
                ) {
                    buttons = record.buttons ?? 0;
                }
                if (record.type === 'releaseAll') {
                    buttons = 0;
                    modifiers = 0;
                }
                const input =
                    record.type === 'text' || record.type === 'releaseAll'
                        ? record
                        : { ...record, buttons, modifiers };
                socket.send(encodeInput(input, generation, 0));
            }
        },
    } satisfies ScreenSource;
}
export const relayEvents: (event: LiveInput) => InputEvent[] = (event) => {
    switch (event.kind) {
        case 'release':
            return [{ type: 'releaseAll' }];
        case 'key': {
            const key = Object.hasOwn(HID_KEYS, event.code) ? HID_KEYS[event.code] : null;
            return key ? [{ type: event.down ? 'keyDown' : 'keyUp', key }] : [];
        }
        case 'text':
            return textEvents(event.text);
        case 'pointer': {
            const { x, y } = event;
            const buttons =
                (event.buttons & 1) | ((event.buttons & 2) << 1) | ((event.buttons & 4) >> 1);
            if (event.phase === 'move') {
                return [{ type: 'pointerMove', x, y, buttons }];
            }
            return [
                {
                    type: event.phase === 'down' ? 'buttonDown' : 'buttonUp',
                    button: event.button === 0 ? 1 : event.button === 1 ? 2 : 3,
                    x,
                    y,
                    buttons,
                },
            ];
        }
        case 'wheel': {
            const vertical = Math.abs(event.dy) >= Math.abs(event.dx);
            const delta = vertical ? -event.dy : event.dx;
            return [
                {
                    type: 'wheel',
                    axis: vertical ? 'vertical' : 'horizontal',
                    x: event.x,
                    y: event.y,
                    delta:
                        Math.sign(delta) *
                        120 *
                        Math.max(1, Math.min(10, Math.round(Math.abs(delta) / 100))),
                },
            ];
        }
    }
};
