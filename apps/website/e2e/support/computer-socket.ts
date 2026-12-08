import { computerProtocolVersion } from '@haus/api';

export interface AttachmentSocket {
    addEventListener: (
        type: string,
        listener: (event: { data: unknown }) => void,
        options?: { once?: boolean }
    ) => void;
    send: (data: string) => void;
}

export function socketOpen(socket: AttachmentSocket) {
    return new Promise<void>((resolve, reject) => {
        socket.addEventListener('open', () => resolve(), { once: true });
        socket.addEventListener('error', () => reject(new Error('Computer socket failed.')), {
            once: true,
        });
    });
}

export function socketMessage(socket: AttachmentSocket) {
    return new Promise<unknown>((resolve) => {
        socket.addEventListener('message', (event) => resolve(JSON.parse(String(event.data))), {
            once: true,
        });
    });
}

export function bootstrapAnswer(socket: AttachmentSocket) {
    return new Promise<unknown>((resolve) => {
        socket.addEventListener('message', (event) => {
            const frame = JSON.parse(String(event.data)) as { mode?: unknown };
            if (frame.mode !== undefined) {
                resolve(frame);
            }
        });
    });
}

export function sendBootstrap(
    socket: AttachmentSocket,
    credential: string,
    phase: 'complete' | 'idle'
) {
    socket.send(
        JSON.stringify({
            architecture: 'arm64',
            bootstrapProtocolVersion: 1,
            credential,
            health: 'healthy',
            operatingSystem: 'darwin',
            productVersion: phase === 'complete' ? '1.1.0' : '1.0.0',
            protocolVersion: phase === 'complete' ? computerProtocolVersion : 999,
            type: 'bootstrap',
            update: {
                activeAgentCount: null,
                detail: phase === 'complete' ? 'Haus Computer updated successfully.' : null,
                downloadedBytes: null,
                failedPhase: null,
                phase,
                targetVersion: phase === 'complete' ? '1.1.0' : null,
                totalBytes: null,
                updatedAt: new Date().toISOString(),
            },
        })
    );
}
