import type { LiveInput, LiveSize } from '@haus/api';
import * as z from 'zod';
import { jpegPixels } from './jpeg-pixels.ts';
import { createPageSize } from './page-size.ts';
import { coordinate, type ScreenHost, type ScreenSource } from './source.ts';

const frame = z.object({
    sessionId: z.number(),
    data: z.string(),
    metadata: z.object({ deviceWidth: z.number(), deviceHeight: z.number() }),
});
const navigation = z.object({
    frame: z.object({ url: z.string(), parentId: z.string().optional() }),
});
const message = z.object({
    method: z.string().optional(),
    params: z.unknown().optional(),
    error: z.unknown().optional(),
});
const ownTabFrameLimit = { maxHeight: 8192, maxWidth: 8192 };
type Dispatch = (method: string, params?: Record<string, unknown>) => void;

interface BrowserPage {
    origin: string;
    ownTab?: { displayScale: number; size: LiveSize };
    socket: WebSocket;
    valid(): boolean;
}

export function streamPage(host: ScreenHost, page: BrowserPage, closedText: string) {
    const { socket } = page;
    let { origin } = page;
    let height = 0;
    let id = 1;
    let width = 0;
    const dispatch: Dispatch = (method, params = {}) =>
        socket.send(JSON.stringify({ id: ++id, method, params }));
    const fail = () => host.fail(closedText);
    socket.onclose = fail;
    socket.onerror = fail;
    socket.onmessage = (event) => {
        if (host.signal.aborted) {
            return;
        }
        if (!page.valid()) {
            fail();
            return;
        }
        const result = message.safeParse(JSON.parse(String(event.data)));
        if (!result.success || result.data.error) {
            fail();
            return;
        }
        const { method, params } = result.data;
        if (method === 'Page.frameNavigated') {
            const next = navigation.safeParse(params);
            if (next.success && !next.data.frame.parentId) {
                const url = URL.parse(next.data.frame.url);
                if (!url || !['http:', 'https:'].includes(url.protocol)) {
                    fail();
                    return;
                }
                origin = url.origin;
            }
        }
        if (method !== 'Page.screencastFrame') {
            return;
        }
        const next = frame.safeParse(params);
        if (!next.success) {
            fail();
            return;
        }
        const { metadata, data, sessionId } = next.data;
        width = Math.round(metadata.deviceWidth);
        height = Math.round(metadata.deviceHeight);
        const shown = pageSize
            ? pageSize.frameArrived({ height, width }, jpegPixels(data))
            : { height, width };
        if (shown?.width && shown.height) {
            host.frame({ kind: 'frame', format: 'jpeg', data, ...shown, origin });
        }
        dispatch('Page.screencastFrameAck', { sessionId });
    };
    dispatch('Page.enable');
    if (page.ownTab) {
        dispatch('Emulation.setFocusEmulationEnabled', { enabled: true });
    }
    const startScreencast = () =>
        dispatch('Page.startScreencast', {
            format: 'jpeg',
            quality: 65,
            ...(page.ownTab ? ownTabFrameLimit : { maxHeight: 1200, maxWidth: 1600 }),
        });
    const pageSize = page.ownTab
        ? createPageSize({
              ...page.ownTab,
              dispatch,
              refresh: () => {
                  dispatch('Page.stopScreencast');
                  startScreencast();
              },
              signal: host.signal,
          })
        : null;
    startScreencast();
    const pressed = new Map<string, LiveInput>();
    return {
        resize: (size) => pageSize?.resize(size),
        valid: () => page.valid() && socket.readyState === 1,
        input(event) {
            if (event.kind === 'release') {
                for (const release of pressed.values()) {
                    browserInput(release, width, height, dispatch);
                }
                pressed.clear();
                return;
            }
            if (event.kind === 'key') {
                if (event.down) {
                    pressed.set(event.code, { ...event, down: false, modifiers: 0 });
                } else {
                    pressed.delete(event.code);
                }
            }
            if (event.kind === 'pointer' && event.phase !== 'move') {
                if (event.phase === 'down') {
                    pressed.set(String(event.button), { ...event, phase: 'up', buttons: 0 });
                } else {
                    pressed.delete(String(event.button));
                }
            }
            browserInput(event, width, height, dispatch);
        },
    } satisfies ScreenSource;
}

export function browserInput(event: LiveInput, width: number, height: number, dispatch: Dispatch) {
    if (event.kind === 'release' || !width || !height) {
        return;
    }
    if (event.kind === 'text') {
        dispatch('Input.insertText', { text: event.text });
        return;
    }
    if (event.kind === 'key') {
        const { code, key, keyCode, modifiers, down } = event;
        const text =
            key === 'Enter' ? '\r' : key.length === 1 && !(modifiers & 6) ? key : undefined;
        dispatch('Input.dispatchKeyEvent', {
            type: down ? 'keyDown' : 'keyUp',
            code,
            key,
            modifiers,
            windowsVirtualKeyCode: keyCode,
            ...(down && text ? { text } : {}),
        });
        return;
    }
    const x = coordinate(event.x, width);
    const y = coordinate(event.y, height);
    if (event.kind === 'wheel') {
        dispatch('Input.dispatchMouseEvent', {
            type: 'mouseWheel',
            x,
            y,
            deltaX: event.dx,
            deltaY: event.dy,
        });
        return;
    }
    const types = { down: 'mousePressed', move: 'mouseMoved', up: 'mouseReleased' } as const;
    dispatch('Input.dispatchMouseEvent', {
        type: types[event.phase],
        x,
        y,
        buttons: event.buttons,
        button: event.phase === 'move' ? 'none' : ['left', 'middle', 'right'][event.button],
        clickCount: event.phase === 'move' ? 0 : 1,
    });
}
