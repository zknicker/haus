import { execFile } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { _electron, expect, type Page, type ElectronApplication, test } from '@playwright/test';
import electronPath from 'electron';

const website = fileURLToPath(new URL('../../', import.meta.url));
const build = join(website, '../nova/.build');

export interface Run {
    output: string;
    port: string;
}
type ElectronStep<T> = (page: Page, app: ElectronApplication) => Promise<T>;
interface Journey extends Run {
    electron: <T>(step: ElectronStep<T>) => Promise<T>;
}

export function parity(
    journey: 'chat.all' | 'shell.tabs',
    compare: (run: Journey) => Promise<object>
) {
    test(journey, async ({ baseURL }) => {
        test.setTimeout(90_000);
        const { HAUS_E2E_RUN_ID: runId, HAUS_SERVER_PORT: port } = process.env;
        if (
            !(
                runId &&
                port &&
                baseURL &&
                process.env.HAUS_DEV_STACK === '1' &&
                process.env.NODE_ENV === 'test'
            )
        ) {
            throw new Error('Run with the isolated Haus E2E harness and HAUS_DEV_STACK=1');
        }
        const output = join(build, 'parity', runId);
        mkdirSync(join(build, 'parity'), { recursive: true });
        mkdirSync(output);
        console.log('Parity evidence', output);
        const report = (result: object) =>
            writeFileSync(
                join(output, 'result.json'),
                JSON.stringify({ journey, runId, ...result }, null, 2)
            );
        report({ status: 'incomplete' });
        try {
            const result = await compare({
                output,
                port,
                electron: (step) => withElectron(baseURL, runId, output, step),
            });
            report({ status: 'passed', ...result });
        } catch (error) {
            report({ status: 'failed', error: String(error) });
            throw error;
        }
    });
}

async function withElectron<T>(
    baseURL: string,
    runId: string,
    output: string,
    compare: ElectronStep<T>
) {
    const stackId = `nova-${runId}`;
    const env: Record<string, string> = {};
    for (const [key, value] of Object.entries(process.env)) {
        if (value !== undefined && key !== 'HAUS_WEBSITE_PORT') {
            env[key] = value;
        }
    }
    const app = await _electron.launch({
        args: ['--disable-http-cache', 'electron/main.cjs'],
        cwd: website,
        env: { ...env, HAUS_DEV_STACK_ID: stackId, HAUS_ELECTRON_DEV_URL: baseURL },
        executablePath: String(electronPath),
    });

    let profile: string | undefined;
    try {
        const page = await app.firstWindow();
        profile = await app.evaluate(({ app }) => app.getPath('userData'));
        expect(basename(profile)).toBe(stackId);
        const checked = await compare(page, app);
        await page.screenshot({ path: join(output, 'electron.png') });
        return checked;
    } finally {
        await app.close();
        if (profile?.endsWith(`/Haus Dev/${stackId}`)) {
            await promisify(execFile)('/usr/bin/trash', [profile]);
        }
    }
}

export function nova(
    run: Run,
    step: 'send' | 'read' | 'tabs',
    draft: string,
    incoming: string,
    signal: AbortSignal
) {
    return promisify(execFile)(
        join(build, 'Haus Nova.app/Contents/MacOS/Nova'),
        ['--parity', step, run.port, draft, incoming, run.output],
        { timeout: 30_000, signal }
    );
}
