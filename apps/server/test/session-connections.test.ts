import { expect, test } from 'bun:test';
import { type SessionConnection, SessionConnections } from '../src/identity/session-connections.ts';

test('local sign-out closes tracked WebSocket and SSE connections for one Haus session', () => {
    const connections = new SessionConnections();
    const websocket = fakeConnection('has_same_session');
    const sse = fakeConnection('has_same_session');
    const otherSession = fakeConnection('has_other_session');

    connections.track(websocket.connection);
    connections.track(sse.connection);
    connections.track(otherSession.connection);
    connections.revoke('has_same_session');
    connections.revoke('has_same_session');

    expect([websocket.closes, sse.closes, otherSession.closes]).toEqual([1, 1, 0]);
});

test('session expiry closes its connection as soon as access expires', async () => {
    const connections = new SessionConnections();
    const sse = fakeConnection('has_expiring_session', Date.now() + 20);

    connections.track(sse.connection);
    await sse.closedAt;

    expect(sse.closes).toBe(1);
});

test('fresh admission renews only its session connections past the old access expiry', async () => {
    const connections = new SessionConnections();
    const startedAt = Date.now();
    const voice = fakeConnection('has_renewed_session', startedAt + 80);
    const other = fakeConnection('has_other_session', startedAt + 80);

    connections.track(voice.connection);
    connections.track(other.connection);
    connections.renew('has_renewed_session', startedAt + 260);

    const [otherClosedAt, voiceClosedAt] = await Promise.all([other.closedAt, voice.closedAt]);
    expect(otherClosedAt - startedAt).toBeGreaterThanOrEqual(79);
    expect(voiceClosedAt - startedAt).toBeGreaterThanOrEqual(259);
});

function fakeConnection(sessionId: string, expiresAt = Date.now() + 60_000) {
    const listeners = new Set<() => void>();
    const closed = Promise.withResolvers<number>();
    const fake = { closedAt: closed.promise, closes: 0, connection: {} as SessionConnection };
    fake.connection = {
        close() {
            fake.closes += 1;
            if (fake.closes > 1) {
                return;
            }
            closed.resolve(Date.now());
            for (const listener of listeners) {
                listener();
            }
        },
        expiresAt,
        key: {},
        onClose(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        sessionId,
    };
    return fake;
}
