import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, relative } from 'node:path';
import { startSharedTestPostgres } from '../test/postgres-cluster.ts';

const root = join(import.meta.dir, '..');
const timingsDirectory = join(root, 'node_modules', '.cache', 'haus-server-test-timings');
// WARNING: Bun's 5s default also bounds hooks, and a file's beforeAll boots a Server.
const testTimeoutMs = 30_000;
const slowestShown = 10;

const privateNetworkTestFiles = new Set([
    'src/server-mcp/oauth-clients.test.ts',
    'src/server-mcp/secure-fetch.test.ts',
    'test/haus-agent-run.test.ts',
    'test/mcp-dispatch-id.test.ts',
    'test/mcp-inventory.test.ts',
    'test/mcp-oauth-reauth.test.ts',
    'test/mcp-oauth-relay.test.ts',
]);

const requested = process.argv.slice(2);
const files = requested.length > 0 ? requested : discoverTestFiles();
const workers = readWorkerCount();
const startedAt = performance.now();
const postgres = await startSharedTestPostgres();
const children = new Set<ReturnType<typeof spawn>>();

process.once('SIGINT', () => {
    for (const child of children) {
        child.kill('SIGINT');
    }
});

const groups = [
    {
        environment: {},
        files: files.filter((file) => !privateNetworkTestFiles.has(file)),
        name: 'server',
    },
    {
        environment: { HAUS_MCP_ALLOW_PRIVATE_NETWORKS: 'true' },
        files: files.filter((file) => privateNetworkTestFiles.has(file)),
        name: 'private-network',
    },
].filter((group) => group.files.length > 0);

console.log(`Running ${files.length} Server test files on ${workers} workers.`);
mkdirSync(timingsDirectory, { recursive: true });
const results = await Promise.all(
    groups.map((group) =>
        runGroup(group.name, group.files, { ...postgres.environment, ...group.environment })
    )
);
await postgres.stop();

for (const result of results) {
    const output = result.output.trimEnd();
    console.log(result.status === 0 ? output.split('\n').slice(-4).join('\n') : output);
}

const requestedFiles = new Set(files);
const timings = Object.entries(
    Object.assign({}, ...groups.map((group) => readTimings(group.name))) as Record<string, number>
)
    .filter(([file]) => requestedFiles.has(file))
    .sort((a, b) => b[1] - a[1])
    .slice(0, slowestShown);
console.log(`\nSlowest ${timings.length} files:`);
for (const [file, milliseconds] of timings) {
    console.log(`  ${seconds(milliseconds)}  ${file}`);
}

const failed = results.some((result) => result.status !== 0);
console.log(
    `\n${files.length} Server test files ${failed ? 'ran with failures' : 'passed'} in ${seconds(performance.now() - startedAt)}.`
);
process.exit(failed ? 1 : 0);

function runGroup(name: string, groupFiles: string[], environment: Record<string, string>) {
    const timingsPath = join(timingsDirectory, `${name}.json`);
    const timingsArguments = [`--timings=${timingsPath}`, '--update-timings'];
    return new Promise<{ output: string; status: number }>((resolve) => {
        const child = spawn(
            'bun',
            [
                'test',
                `--parallel=${Math.min(workers, groupFiles.length)}`,
                '--no-isolate',
                '--only-failures',
                `--timeout=${testTimeoutMs}`,
                ...timingsArguments,
                ...groupFiles,
            ],
            {
                cwd: root,
                env: { ...process.env, ...environment },
                stdio: ['ignore', 'pipe', 'pipe'],
            }
        );
        children.add(child);
        let output = '';
        child.stdout.on('data', (chunk) => {
            output += String(chunk);
        });
        child.stderr.on('data', (chunk) => {
            output += String(chunk);
        });
        child.once('close', (code, signal) => {
            children.delete(child);
            resolve({
                output: signal ? `${output}\nKilled by ${signal}.` : output,
                status: code ?? 1,
            });
        });
    });
}

function readTimings(name: string) {
    const path = join(timingsDirectory, `${name}.json`);
    const timings: { files: Record<string, number> } = existsSync(path)
        ? JSON.parse(readFileSync(path, 'utf8'))
        : { files: {} };
    return timings.files;
}

function readWorkerCount() {
    const configured = process.env.HAUS_TEST_WORKERS;
    if (configured === undefined) {
        return Math.max(1, Math.floor(availableParallelism() / 2));
    }
    const count = Number(configured);
    if (!Number.isInteger(count) || count < 1) {
        throw new Error(`HAUS_TEST_WORKERS must be a positive integer, not "${configured}".`);
    }
    return count;
}

function seconds(milliseconds: number) {
    return `${(milliseconds / 1000).toFixed(1)}s`;
}

function discoverTestFiles() {
    return ['test', 'src']
        .flatMap((directory) =>
            readdirSync(join(root, directory), { recursive: true, withFileTypes: true })
        )
        .filter((entry) => entry.isFile() && entry.name.endsWith('.test.ts'))
        .map((entry) => relative(root, join(entry.parentPath, entry.name)))
        .sort();
}
