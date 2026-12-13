import { settleRealtime } from './realtime-capture.ts';

let drains = 0;

export async function drainComputerFrames(socket: WebSocket) {
    drains += 1;
    const processId = `prc_framedrain${String(drains).padStart(6, '0')}`;
    const acknowledged = new Promise<void>((resolve) => {
        const listener = (event: MessageEvent) => {
            const frame = JSON.parse(String(event.data)) as { processId?: string; type: string };
            if (frame.type === 'process-exit-ack' && frame.processId === processId) {
                socket.removeEventListener('message', listener);
                resolve();
            }
        };
        socket.addEventListener('message', listener);
    });
    socket.send(
        JSON.stringify({
            agentId: 'agt_framedrainnobody',
            cursor: 0,
            exitCode: 0,
            exitedAt: '2026-10-09T12:00:00.000Z',
            processId,
            sessionGeneration: 1,
            startedAt: '2026-10-09T12:00:00.000Z',
            tail: '',
            type: 'process-exit',
        })
    );
    await acknowledged;
    await settleRealtime();
}
