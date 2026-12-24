import { spawn } from 'node:child_process';
import { rename, writeFile } from 'node:fs/promises';

const [kind = '', ...rest] = process.argv.slice(2);
const { HAUS_STARTED_BY: _tag, ...untagged } = process.env;

if (kind === 'detached' || kind === 'untagged') {
    const child = spawn(process.execPath, [import.meta.path, ...rest], {
        detached: kind === 'detached',
        env: kind === 'untagged' ? untagged : process.env,
        stdio: 'ignore',
    });
    if (kind === 'detached') {
        child.unref();
    }
} else {
    const [file = ''] = rest;
    const server = Bun.serve({
        fetch: () =>
            kind === 'page'
                ? new Response('<h1>hi</h1>', { headers: { 'content-type': 'text/html' } })
                : Response.json({ ok: true }),
        port: 0,
    });
    await writeFile(`${file}.partial`, JSON.stringify({ pid: process.pid, port: server.port }));
    await rename(`${file}.partial`, file);
}
