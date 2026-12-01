export const memoryCharacterCap = 16_000;

export const memoryWarningCharacters = 12_000;

export const memoryFileName = 'MEMORY.md';

export function formatMemoryBlock(content: string) {
    const body = content.trimEnd();
    const capped = body.length > memoryCharacterCap ? cutAtLine(body) : body;
    const notice = sizeNotice(body.length);
    return [
        '<haus-memory>',
        `Your ${memoryFileName}, as it is now. Haus puts it here whenever it changed since this session last saw it.`,
        '',
        capped,
        ...(notice ? ['', notice] : []),
        '</haus-memory>',
    ].join('\n');
}

const roomMoves =
    'move detail into a note in notes/ and leave a one-line pointer, and merge or drop stale lines. Shortening words or dropping spaces saves little and makes it harder to read.';

function sizeNotice(length: number) {
    if (length > memoryCharacterCap) {
        return `[${memoryFileName} is ${count(length)} characters, over the ${count(memoryCharacterCap)}-character limit, so Haus cut it at the last full line above and the rest did not arrive. Rewrite ${memoryFileName} now as an index: ${roomMoves}]`;
    }
    if (length > memoryWarningCharacters) {
        return `[${memoryFileName} is ${count(length)} of ${count(memoryCharacterCap)} characters. Make room before it fills: ${roomMoves}]`;
    }
    return null;
}

function count(value: number) {
    return value.toLocaleString('en-US');
}

function cutAtLine(body: string) {
    const lastBreak = body.lastIndexOf('\n', memoryCharacterCap);
    return (lastBreak > 0 ? body.slice(0, lastBreak) : body.slice(0, memoryCharacterCap)).trimEnd();
}
