import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAttachmentStore } from './attachment-store.ts';
import { normalizeHttpOrigin } from './haus-origin.ts';

test('validates HTTP origins without rewriting custom servers', () => {
    expect(normalizeHttpOrigin('https://haus.chat/path')).toBe('https://haus.chat');
    expect(normalizeHttpOrigin('http://localhost:1234/path')).toBe('http://localhost:1234');
    expect(() => normalizeHttpOrigin('file:///tmp/app')).toThrow('HTTP(S)');
});

test('attachment reads keep the credential, and listings never carry it', async () => {
    const root = await mkdtemp(join(tmpdir(), 'haus-attachment-migration-'));
    const directory = join(root, 'servers', 'srv_test');
    const attachment = {
        computerId: 'cmp_test',
        credential: 'unchanged-attachment-credential',
        serverId: 'srv_test',
        serverOrigin: 'https://haus.chat',
        slug: 'test',
    };
    try {
        await mkdir(directory, { recursive: true });
        await writeFile(join(directory, 'attachment.json'), JSON.stringify(attachment));
        const store = createAttachmentStore(root);
        const { credential: _, ...record } = attachment;
        expect(await store.readAttachment('srv_test')).toEqual(attachment);
        expect(await store.findAttachment('test')).toEqual(record);
        expect(await store.listAttachments()).toEqual([record]);
        expect(await store.readAttachment('../outside')).toBeNull();
        expect(JSON.parse(await readFile(join(directory, 'attachment.json'), 'utf8'))).toEqual(
            attachment
        );
    } finally {
        await rm(root, { force: true, recursive: true });
    }
});
