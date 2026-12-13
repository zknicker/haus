import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const entrypoint = fileURLToPath(new URL('./bin.ts', import.meta.url));

export async function runAgentCliProcess(argv: string[], env: Record<string, string> = {}) {
    const child = Bun.spawn([process.execPath, entrypoint, ...argv], {
        env: { ...process.env, ...env },
        stderr: 'pipe',
        stdout: 'pipe',
    });
    const [exitCode, stderr, stdout] = await Promise.all([
        child.exited,
        new Response(child.stderr).text(),
        new Response(child.stdout).text(),
    ]);
    return { exitCode, stderr, stdout };
}

export async function withAgentServer<Result>(
    respond: (path: string) => Response,
    run: (
        env: Record<string, string>,
        requests: ReadonlyArray<AgentServerRequest>
    ) => Promise<Result>
) {
    const directory = mkdtempSync(join(tmpdir(), 'haus-agent-cli-test-'));
    const tokenFile = join(directory, 'token');
    writeFileSync(tokenFile, `grta_${'a'.repeat(43)}`);
    const requests: AgentServerRequest[] = [];
    const server = Bun.serve({
        hostname: '127.0.0.1',
        port: 0,
        async fetch(request) {
            const path = new URL(request.url).pathname;
            requests.push({ body: await request.text(), method: request.method, path });
            return respond(path);
        },
    });
    try {
        return await run(
            {
                HAUS_AGENT_ID: 'agt_wren',
                HAUS_AGENT_TOKEN_FILE: tokenFile,
                HAUS_SERVER_URL: server.url.origin,
            },
            requests
        );
    } finally {
        server.stop(true);
        rmSync(directory, { force: true, recursive: true });
    }
}

interface AgentServerRequest {
    body: string;
    method: string;
    path: string;
}
