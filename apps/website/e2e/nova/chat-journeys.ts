import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type ElectronApplication, expect, type Page } from '@playwright/test';
import { assertOpaqueId } from '../support/server.ts';
import { nova, type Run, type setupPeer } from './journey.ts';
import type { NovaChatStep } from './steps.ts';

type Fixture = Awaited<ReturnType<typeof setupPeer>>;

export function chatMarkers() {
    return { electron: 'Electron ' + randomUUID(), nova: 'Nova ' + randomUUID() };
}

export async function novaChat<T>(
    run: Run,
    step: NovaChatStep,
    markers: ReturnType<typeof chatMarkers>,
    request: object
) {
    writeFileSync(join(run.output, step + '-input.json'), JSON.stringify(request));
    await nova(run, step, markers.electron, markers.nova, AbortSignal.timeout(30_000));
    return JSON.parse(readFileSync(join(run.output, step + '.json'), 'utf8')) as T;
}

export async function verifyNovaCaptures(
    app: ElectronApplication,
    output: string,
    files: string[]
) {
    const valid = await app.evaluate(
        ({ nativeImage }, paths) =>
            paths.every((path) => {
                const image = nativeImage.createFromPath(path);
                return (
                    !image.isEmpty() &&
                    image.toBitmap().every((byte, i) => i % 4 !== 3 || byte === 255)
                );
            }),
        files.map((file) => join(output, file))
    );
    expect(valid, 'Nova captures must include the opaque Metal scene').toBe(true);
}

export function readChatMarkers(fixture: Fixture, markers: string[]) {
    return JSON.parse(
        fixture.sql(`
            select coalesce(json_agg(json_build_object(
                'id', id, 'serverId', server_id, 'chatId', chat_id, 'content', content,
                'sequence', sequence, 'authorId', author_user_id, 'parentId', reply_to_message_id,
                'rootId', reply_root_message_id
            ) order by sequence), '[]')
            from chat_messages where content in (${markers.map(sqlString).join(',')})
        `)
    ) as {
        authorId: string | null;
        chatId: string;
        content: string;
        id: string;
        parentId: string | null;
        rootId: string | null;
        sequence: number;
        serverId: string;
    }[];
}

export function messageRow(page: Page, messageId: string) {
    assertOpaqueId(messageId);
    return page.locator(`[data-slot="context-menu-trigger"][data-message-id="${messageId}"]`);
}

export function sqlString(value: string) {
    return "'" + value.replaceAll("'", "''") + "'";
}
