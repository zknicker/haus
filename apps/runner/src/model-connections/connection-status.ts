import { createHash } from 'node:crypto';
import type { RunnerConnectionStatusFrame, RunnerModelConnection } from '@haus/api';
import type { RunnerLink } from '../run-context.ts';
import type { RunTurnResult } from '../turn/run-turn.ts';
import { SessionFailureError } from '../turn/turn-failure.ts';
import type { ConnectionBook } from './connection-book.ts';

const detailMax = 500;

export function createConnectionStatus(link: RunnerLink, book: ConnectionBook) {
    const lastSent = new Map<string, string>();
    return {
        afterTurn(connection: RunnerModelConnection, result: RunTurnResult) {
            const report = statusOf(result);
            if (report?.status === 'failed' && connection.credential.kind === 'oauth') {
                book.refuseAccess(connection.id, connection.credential.credential.access);
            }
            if (!report) {
                return null;
            }
            const sent = createHash('sha256')
                .update(JSON.stringify([report, connection.credential]))
                .digest('hex');
            if (lastSent.get(connection.id) === sent) {
                return null;
            }
            lastSent.set(connection.id, sent);
            const frame: RunnerConnectionStatusFrame = {
                connectionId: connection.id,
                ...report,
                type: 'runner-connection-status',
            };
            link.send(frame);
            return frame.status;
        },
    };
}

function statusOf(result: RunTurnResult) {
    if (
        result.status === 'failed' &&
        result.failure instanceof SessionFailureError &&
        result.failure.category === 'access'
    ) {
        const detail = result.failure.message.trim().slice(0, detailMax).trim();
        return { status: 'failed' as const, ...(detail ? { detail } : {}) };
    }
    return result.status === 'completed' ? { status: 'ready' as const } : null;
}
