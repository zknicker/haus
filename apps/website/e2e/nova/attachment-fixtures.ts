import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import { sqlString } from './chat-journeys.ts';
import type { setupPeer } from './journey.ts';

export type Files = ReturnType<typeof stageFiles>;
export type Fixture = Awaited<ReturnType<typeof setupPeer>>;
export interface Attachment {
    filename: string;
    id: string;
    mediaType: string;
    sizeBytes: number;
}

export function stageFiles(output: string, client: string) {
    const sources = ['app-icons/santa/favicon-192.png', 'favicon-32.png'] as const;
    const marker = randomUUID();
    const stage = (index: number, source?: string) => {
        const filename = `${client}-${index}-${marker}.${source ? 'png' : 'txt'}`;
        const path = join(output, filename);
        if (source) {
            copyFileSync(fileURLToPath(new URL('../../public/' + source, import.meta.url)), path);
        } else {
            writeFileSync(path, 'Notes ' + index + ' ' + marker);
        }
        const data = readFileSync(path);
        return {
            filename,
            path,
            sha256: createHash('sha256').update(data).digest('hex'),
            sizeBytes: data.length,
            mediaType: source ? 'image/png' : 'text/plain',
            width: source ? data.readUInt32BE(16) : 0,
        };
    };
    return [stage(1, sources[0]), stage(2, sources[1]), stage(3), stage(4), stage(5)] as const;
}

export function readAttachments(fixture: Fixture, files: Files, messageId: string) {
    const rows = JSON.parse(
        fixture.sql(`
            select coalesce(json_agg(json_build_object(
                'id', id, 'filename', filename, 'mediaType', media_type, 'sizeBytes', byte_size,
                'messageId', message_id, 'position', message_position, 'state', state, 'sha256', sha256,
                'chatId', chat_id, 'serverId', server_id, 'userId', uploader_user_id
            ) order by message_position), '[]')
            from attachments where filename in (${files.map((file) => sqlString(file.filename)).join(',')})
        `)
    ) as Attachment[];
    expect(rows).toEqual(
        files.map(({ filename, mediaType, sha256, sizeBytes }, position) =>
            expect.objectContaining({
                id: expect.stringMatching(/^att_/u),
                filename,
                mediaType,
                sizeBytes,
                messageId,
                position,
                sha256,
                state: 'ready',
                chatId: fixture.chatId,
                serverId: fixture.serverId,
                userId: fixture.owner,
            })
        )
    );
    return rows.map(({ id, filename, mediaType, sizeBytes }) => ({
        id,
        filename,
        mediaType,
        sizeBytes,
    }));
}
