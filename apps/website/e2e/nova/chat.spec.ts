import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { _electron, expect, type Page, test } from '@playwright/test';
import electronPath from 'electron';
import { serverStateFile } from '../support/server-state.ts';
import { openChannel, runPsql } from '../support/server.ts';

const website = fileURLToPath(new URL('../../', import.meta.url));
const build = join(website, '../nova/.build');

test('chat.all', async ({ baseURL }) => {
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
            JSON.stringify({ journey: 'chat.all', runId, ...result }, null, 2)
        );
    report({ status: 'incomplete' });
    const stackId = `nova-${runId}`;
    const env: Record<string, string> = {};
    for (const [key, value] of Object.entries(process.env)) {
        if (value !== undefined && key !== 'HAUS_WEBSITE_PORT') {
            env[key] = value;
        }
    }
    try {
        const app = await _electron.launch({
            args: ['--disable-http-cache', 'electron/main.cjs'],
            cwd: website,
            env: { ...env, HAUS_DEV_STACK_ID: stackId, HAUS_ELECTRON_DEV_URL: baseURL },
            executablePath: String(electronPath),
        });
        let checked;
        let profile: string | undefined;
        try {
            const page = await app.firstWindow();
            profile = await app.evaluate(({ app }) => app.getPath('userData'));
            expect(basename(profile)).toBe(stackId);
            checked = await compareChat(page, output, port);
            await page.screenshot({ path: join(output, 'electron.png') });
            const opaque = await app.evaluate(
                ({ nativeImage }, paths) =>
                    paths.every((path) => {
                        const frame = nativeImage.createFromPath(path);
                        return (
                            !frame.isEmpty() &&
                            frame.toBitmap().every((byte, i) => i % 4 !== 3 || byte === 255)
                        );
                    }),
                [join(output, 'nova.png'), join(output, 'nova-dark.png')]
            );
            expect(opaque, 'Nova must composite native text over the Metal background').toBe(true);
        } finally {
            await app.close();
            if (profile?.endsWith(`/Haus Dev/${stackId}`)) {
                await promisify(execFile)('/usr/bin/trash', [profile]);
            }
        }
        report({ status: 'passed', ...checked });
    } catch (error) {
        report({ status: 'failed', error: String(error) });
        throw error;
    }
});

async function compareChat(page: Page, output: string, port: string) {
    const first = `Electron ${randomUUID()}`;
    const second = `Nova ${randomUUID()}`;
    const { databaseUrl } = JSON.parse(readFileSync(serverStateFile(), 'utf8'));
    const read = () =>
        JSON.parse(
            runPsql(
                databaseUrl,
                `
        select coalesce(json_agg(json_build_object(
            'id', m.id, 'sequence', m.sequence, 'content', m.content, 'chatId', m.chat_id, 'isAll', c.is_all
        ) order by m.sequence), '[]')
        from chat_messages m join chats c on c.id = m.chat_id and c.server_id = m.server_id
        where m.content in ('${first}', '${second}')`
            )
        ) as {
            id: string;
            sequence: number;
            content: string;
            chatId: string;
            isAll: boolean;
        }[];
    const ready = join(output, 'ready');
    const controller = new AbortController();
    const nova = (step: 'send' | 'read') =>
        promisify(execFile)(
            join(build, 'Haus Nova.app/Contents/MacOS/Nova'),
            ['--parity', step, port, first, second, output],
            { timeout: 30_000, signal: controller.signal }
        );
    await openChannel(page, 'all');
    const sendFromElectron = async () => {
        await expect.poll(() => existsSync(ready), { timeout: 15_000 }).toBe(true);
        await page.getByRole('textbox', { name: 'Message all' }).fill(first);
        await page.getByRole('button', { name: 'Send', exact: true }).click();
        await expect(page.getByText(second, { exact: true })).toBeInViewport({ timeout: 15_000 });
    };
    try {
        await Promise.all([nova('send'), sendFromElectron()]);
        await nova('read');
    } finally {
        controller.abort();
    }
    const rows = read();
    expect(rows.map((row) => row.content)).toEqual([first, second]);
    const chatId = readFileSync(ready, 'utf8');
    expect(rows.every((row) => row.isAll && row.chatId === chatId)).toBe(true);
    const messages = rows.map(({ id, sequence, content }) => ({ id, sequence, content }));
    expect(JSON.parse(readFileSync(join(output, 'nova.json'), 'utf8'))).toEqual({
        chatId,
        messages,
    });
    await page.reload();
    await openChannel(page, 'all');
    const visible = page
        .getByText(first, { exact: true })
        .or(page.getByText(second, { exact: true }))
        .filter({ visible: true });
    await expect(visible).toHaveText([first, second]);
    for (const marker of await visible.all()) {
        await expect(marker).toBeInViewport({ ratio: 1 });
    }
    const ids = await visible.evaluateAll((nodes) =>
        nodes.map((node) => node.closest('[data-message-id]')?.getAttribute('data-message-id'))
    );
    expect(ids).toEqual(messages.map((row) => row.id));
    return { chatId, messages, electronMessageIds: ids };
}
