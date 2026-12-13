export async function serveBrowserFixture(entrypoint: string, html: string) {
    const build = await Bun.build({
        define: {
            'import.meta.env': JSON.stringify({ DEV: true, MODE: 'test', PROD: false }),
            'process.env.NODE_ENV': JSON.stringify('development'),
        },
        entrypoints: [entrypoint],
        target: 'browser',
    });
    const [bundle] = build.outputs;
    if (!(build.success && bundle)) {
        throw new AggregateError(build.logs, `Could not build browser fixture: ${entrypoint}`);
    }
    return Bun.serve({
        hostname: '127.0.0.1',
        port: 0,
        fetch(request) {
            if (new URL(request.url).pathname === '/fixture.js') {
                return new Response(bundle, {
                    headers: { 'content-type': 'application/javascript' },
                });
            }
            return new Response(
                `<!doctype html><html><body>${html}<script type="module" src="/fixture.js"></script></body></html>`,
                { headers: { 'content-type': 'text/html' } }
            );
        },
    });
}
