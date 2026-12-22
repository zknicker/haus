import { stripVTControlCharacters } from 'node:util';

const maxChars = 100_000;

export function createOutputRing() {
    let text = '';
    return {
        append(chunk: string) {
            text += chunk;
            if (text.length > maxChars * 2) {
                text = lastChars(text, maxChars);
            }
        },
        read() {
            return lastChars(readable(text), maxChars);
        },
        tail(lines: number, chars: number) {
            return lastChars(readable(text).trim().split('\n').slice(-lines).join('\n'), chars);
        },
    };
}
export type OutputRing = ReturnType<typeof createOutputRing>;

function lastChars(text: string, chars: number) {
    if (text.length <= chars) {
        return text;
    }
    const cut = text.slice(-chars);
    const line = cut.indexOf('\n');
    return line === -1 ? cut : cut.slice(line + 1);
}

function readable(text: string) {
    return stripVTControlCharacters(text)
        .split('\n')
        .map((line) => {
            const shown = line.replace(/\r+$/u, '');
            return shown.slice(shown.lastIndexOf('\r') + 1);
        })
        .join('\n');
}
