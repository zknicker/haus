import { afterEach, expect, test } from 'bun:test';
import { appListener, listenersOf } from './listening-ports.ts';

const servers: Bun.Server<undefined>[] = [];

afterEach(async () => {
    for (const server of servers.splice(0)) {
        await server.stop(true);
    }
});

const page = () => new Response('<h1>hi</h1>', { headers: { 'content-type': 'text/html' } });

test('an app that listens on IPv6 alone is found', async () => {
    const port = listen({ fetch: page, hostname: '::', ipv6Only: true });

    expect(await appListener(await listenersAt([port]), { declared: null, portBase: 1 })).toBe(
        port
    );
});

test('ports that never answer are asked together, not one after another', async () => {
    const together = 3;
    const allAsked = Promise.withResolvers<string>();
    let open = 0;
    const waitsForTheOthers = async (request: Request) => {
        open += 1;
        request.signal.addEventListener('abort', () => {
            open -= 1;
        });
        if (open === together) {
            allAsked.resolve('asked together');
        }
        await allAsked.promise;
        return Response.json({ ok: true });
    };
    const quiet = Array.from({ length: together }, () => listen({ fetch: waitsForTheOthers }));
    const found = appListener(await listenersAt(quiet), { declared: null, portBase: 1 }).then(
        (port) => (port === null ? 'no page' : port)
    );

    expect(await Promise.race([allAsked.promise, found])).toBe('asked together');
    expect(await found).toBe('no page');
});

test('of two pages, the port the repo declares wins', async () => {
    const [first, second] = [listen({ fetch: page }), listen({ fetch: page })];
    const listeners = await listenersAt([first, second]);

    expect(await appListener(listeners, { declared: first, portBase: 1 })).toBe(first);
    expect(await appListener(listeners, { declared: second, portBase: 1 })).toBe(second);
});

async function listenersAt(ports: readonly number[]) {
    const found = (await listenersOf([process.pid])).filter(({ port }) => ports.includes(port));
    expect(found.map(({ port }) => port).sort()).toEqual([...ports].sort());
    return found;
}

function listen(options: {
    fetch: (request: Request) => Promise<Response> | Response;
    hostname?: string;
    ipv6Only?: boolean;
}) {
    const server = Bun.serve({ ...options, port: 0 });
    servers.push(server);
    if (server.port === undefined) {
        throw new Error('The server has no port.');
    }
    return server.port;
}
