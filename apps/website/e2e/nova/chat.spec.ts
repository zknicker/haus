import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { serverStateFile } from '../support/server-state.ts';
import { openChannel, runPsql } from '../support/server.ts';
import { parity, nova } from './journey.ts';

parity('chat.all', (run) =>
    run.electron(async (page, app) => {
        const { output } = run;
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
        await openChannel(page, 'all');
        const sendFromElectron = async () => {
            await expect.poll(() => existsSync(ready), { timeout: 15_000 }).toBe(true);
            await page.getByRole('textbox', { name: 'Message all' }).fill(first);
            await page.getByRole('button', { name: 'Send', exact: true }).click();
            await expect(page.getByText(second, { exact: true })).toBeInViewport({
                timeout: 15_000,
            });
        };
        try {
            await Promise.all([
                nova(run, 'send', first, second, controller.signal),
                sendFromElectron(),
            ]);
            await nova(run, 'read', first, second, controller.signal);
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
        return { chatId, messages, electronMessageIds: ids };
    })
);
