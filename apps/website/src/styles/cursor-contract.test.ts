import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const shellCss = readFileSync(join(import.meta.dir, '../features/shell/shell.css'), 'utf8').replace(
    /\s+/gu,
    ' '
);
const themeCss = readFileSync(join(import.meta.dir, 'default-theme.css'), 'utf8');
const chatFolders = ['../features/chats', '../features/servers/chat'].map((folder) =>
    join(import.meta.dir, folder)
);
const handCursor = /cursor-pointer|cursor:\s*pointer|--cursor-interactive,\s*pointer/u;

test('every interactive element, links included, keeps the arrow cursor', () => {
    expect(shellCss).toContain('--cursor-interactive: default;');
    expect(shellCss).toContain('a[href] { cursor: var(--cursor-interactive); }');
    expect(shellCss).not.toContain('--cursor-interactive: pointer');
    expect(themeCss).not.toContain('--cursor-interactive: pointer');
});

test('nothing in the chat surfaces forces the pointing hand', () => {
    const offenders = chatFolders
        .flatMap((folder) =>
            readdirSync(folder, { recursive: true, withFileTypes: true })
                .filter(
                    (entry) =>
                        entry.isFile() &&
                        /\.(css|tsx?)$/u.test(entry.name) &&
                        !/\.test\.tsx?$/u.test(entry.name)
                )
                .map((entry) => join(entry.parentPath, entry.name))
        )
        .filter((path) => handCursor.test(readFileSync(path, 'utf8')));

    expect(offenders).toEqual([]);
});
