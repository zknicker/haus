import { once } from 'node:events';
import { connect, createServer, type Socket } from 'node:net';

function accept(client: Socket, blocked: readonly string[]) {
    let buffer = Buffer.alloc(0);
    let greeted = false;
    const read = (data: Buffer) => {
        buffer = Buffer.concat([buffer, data]);
        if (buffer[0] !== 5 || buffer.length > 65536) {
            client.destroy();
            return;
        }
        if (!greeted) {
            const size = 2 + (buffer[1] ?? 256);
            if (buffer.length < size) {
                return;
            }
            if (!buffer.subarray(2, size).includes(0)) {
                client.destroy();
                return;
            }
            client.write(Buffer.from([5, 0]));
            buffer = buffer.subarray(size);
            greeted = true;
        }
        if (buffer.length < 5) {
            return;
        }
        const length = buffer[4] ?? 0;
        if (buffer.length < 7 + length) {
            return;
        }
        client.off('data', read);
        client.pause();
        const host = buffer
            .toString('latin1', 5, 5 + length)
            .toLowerCase()
            .replace(/\.+$/u, '');
        const port = buffer.readUInt16BE(5 + length);
        if (
            buffer[0] !== 5 ||
            buffer[1] !== 1 ||
            buffer[2] !== 0 ||
            buffer[3] !== 3 ||
            !port ||
            !/^[a-z0-9_.-]+$/u.test(host) ||
            blocked.some((domain) => host === domain || host.endsWith('.' + domain))
        ) {
            client.end(Buffer.from([5, 2, 0, 1, 0, 0, 0, 0, 0, 0]));
            return;
        }
        const remote = connect({ host, port });
        const close = () => {
            remote.destroy();
            client.destroy();
        };
        remote.on('error', close);
        remote.on('close', close);
        client.on('close', close);
        remote.once('connect', () => {
            client.setTimeout(0);
            client.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0]));
            remote.write(buffer.subarray(7 + length));
            buffer = Buffer.alloc(0);
            client.pipe(remote).pipe(client);
        });
    };
    client.setTimeout(10000, () => client.destroy());
    client.on('error', () => client.destroy());
    client.on('data', read);
}

export async function siteFilter(blocked: readonly string[]) {
    const clients = new Set<Socket>();
    const server = createServer((client) => {
        clients.add(client);
        client.on('close', () => clients.delete(client));
        accept(client, blocked);
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') {
        server.close();
        throw new Error('Could not start browser site filter.');
    }
    return {
        proxyServer: 'socks5://127.0.0.1:' + address.port,
        close() {
            server.close();
            for (const client of clients) {
                client.destroy();
            }
        },
    };
}
