import { appProtocolVersion, liveEventSchema, type LiveAction, type LiveView } from '@haus/api';
import * as React from 'react';
import { getAppSessionAccessToken } from '../../../lib/app-auth.tsx';
import { getHausServerOrigin } from '../../../lib/haus-server.tsx';
import { liveSizeOf } from './live-size.ts';
import { screenPainter } from './screen-painter.ts';

const disconnected = 'Live view disconnected.';
export function useLiveScreen(
    target: { agentId: string; computerId: string; serverId: string },
    surface: LiveView['surface'],
    port?: number
) {
    const canvas = React.useRef<HTMLCanvasElement>(null);
    const socket = React.useRef<WebSocket | null>(null);
    const { agentId, serverId, computerId } = target;
    const [state, setState] = React.useState({
        origin: '',
        ready: false,
        control: false,
        error: '',
    });
    React.useEffect(() => {
        const element = canvas.current;
        if (!element) {
            return;
        }
        const url = new URL('/trpc/live', getHausServerOrigin());
        url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(url);
        let closed = false;
        let ready = false;
        let origin = '';
        const opening = setTimeout(
            () => fail('No picture received. Try connecting again.'),
            20_000
        );
        const painter = screenPainter(
            element,
            (paintedOrigin) => {
                if (!ready || origin !== paintedOrigin) {
                    clearTimeout(opening);
                    ready = true;
                    origin = paintedOrigin;
                    setState((current) => ({ ...current, ready: true, origin: paintedOrigin }));
                }
            },
            () => fail('This browser could not display the stream.')
        );
        function close() {
            clearTimeout(opening);
            closed = true;
            socket.current = null;
            painter.stop();
            ws.close();
        }
        function fail(error: string) {
            if (closed) {
                return;
            }
            close();
            setState({ error, control: false, ready: false, origin: '' });
        }
        function hide() {
            if (document.hidden && surface !== 'dev-server') {
                fail('Live view stopped while Haus was hidden.');
            }
        }
        document.addEventListener('visibilitychange', hide);
        ws.onopen = () => {
            void Promise.resolve(getAppSessionAccessToken())
                .then((token) => {
                    if (!closed) {
                        ws.send(
                            JSON.stringify({
                                token,
                                version: appProtocolVersion,
                                agentId,
                                serverId,
                                computerId,
                                port,
                                size: surface === 'dev-server' ? liveSizeOf(element) : undefined,
                                surface,
                            })
                        );
                        socket.current = ws;
                    }
                })
                .catch(() => fail(disconnected));
        };
        ws.onclose = () => fail(disconnected);
        ws.onerror = () => fail(disconnected);
        ws.onmessage = (event) => {
            if (closed) {
                return;
            }
            try {
                const data = liveEventSchema.parse(JSON.parse(String(event.data)));
                if (data.kind === 'error') {
                    fail(data.message);
                    return;
                }
                if (data.kind === 'control') {
                    setState((current) => ({ ...current, control: data.active }));
                    return;
                }
                painter.push(data);
            } catch {
                fail('The live stream could not be displayed.');
            }
        };
        return () => {
            document.removeEventListener('visibilitychange', hide);
            close();
        };
    }, [serverId, computerId, agentId, surface, port]);
    const send = React.useCallback((action: LiveAction) => {
        const ws = socket.current;
        if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(action));
        }
    }, []);
    return { ...state, canvas, send };
}
