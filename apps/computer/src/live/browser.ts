import type { LiveInput, LiveSize } from '@haus/api';
import * as z from 'zod';
import { browserTargets, webOrigin } from './browser-targets.ts';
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
    id: z.number().optional(),
    sessionId: z.string().optional(),
    method: z.string().optional(),
    params: z.unknown().optional(),
    error: z.unknown().optional(),
});
const ownTabFrameLimit = { maxHeight: 8192, maxWidth: 8192 };
type Dispatch = (method: string, params?: Record<string, unknown>) => void;

type BrowserPage = {
    origin: string;
    socket: WebSocket;
    valid(): boolean;
} & (
    | { targetId: string; ownTab?: never }
    | { targetId?: never; ownTab: { displayScale: number; size: LiveSize } }
);

function updateOrigin(target: { origin: string }, params: unknown, fail: () => void) {
    const next = navigation.safeParse(params);
    if (!next.success || next.data.frame.parentId) {
        return;
    }
    const origin = webOrigin(next.data.frame.url);
    if (!origin) {
        fail();
        return;
    }
    target.origin = origin;
}

export function streamPage(host: ScreenHost, page: BrowserPage, closedText: string) {
    const { socket } = page;
    const opener = { origin: page.origin, sessionId: undefined };
    let active: { origin: string; sessionId?: string } = opener;
    let height = 0;
    let id = 1;
    let width = 0;
    const send = (method: string, params: Record<string, unknown>, sessionId?: string) => {
        socket.send(JSON.stringify({ id: ++id, method, params, sessionId }));
        return id;
    };
    const dispatch: Dispatch = (method, params = {}) => send(method, params, active.sessionId);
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
        if (!result.success) {
            fail();
            return;
        }
        const { method, params, sessionId: from } = result.data;
        if (from === undefined && targets?.(result.data)) {
            return;
        }
        if (from !== undefined && from !== active.sessionId) {
            return;
        }
        if (result.data.error) {
            fail();
            return;
        }
        if (method === 'Page.frameNavigated') {
            updateOrigin(from ? active : opener, params, fail);
            return;
        }
        if (method !== 'Page.screencastFrame' || from !== active.sessionId) {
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
            host.frame({ kind: 'frame', format: 'jpeg', data, ...shown, origin: active.origin });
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
    function release() {
        for (const event of pressed.values()) {
            browserInput(event, width, height, dispatch);
        }
        pressed.clear();
    }
    let viewport: LiveSize | undefined;
    function fit({ width, height, scale }: LiveSize) {
        dispatch('Emulation.setDeviceMetricsOverride', {
            width,
            height,
            deviceScaleFactor: scale,
            mobile: false,
        });
    }
    function restore() {
        if (viewport) {
            dispatch('Emulation.clearDeviceMetricsOverride');
            viewport = undefined;
        }
    }
    const targets = page.targetId
        ? browserTargets(page.targetId, send, (popup) => {
              if (popup) {
                  release();
                  dispatch('Page.stopScreencast');
                  if (viewport) {
                      dispatch('Emulation.clearDeviceMetricsOverride');
                  }
              } else {
                  pressed.clear();
              }
              width = 0;
              height = 0;
              active = popup ?? opener;
              dispatch('Page.bringToFront');
              if (popup) {
                  dispatch('Page.enable');
              }
              if (viewport) {
                  fit(viewport);
              }
              startScreencast();
          })
        : null;
    return {
        restore,
        resize(size) {
            if (pageSize) {
                pageSize.resize(size);
                return;
            }
            viewport = size;
            fit(size);
        },
        valid: () => page.valid() && socket.readyState === 1,
        input(event) {
            if (event.kind === 'release') {
                release();
                return;
            }
            if (!width || !height) {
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
