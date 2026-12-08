const CODES = {
    reset: '[0m',
    bold: '[1m',
    dim: '[2m',
    accent: '[38;5;213m',
    yellow: '[33m',
    red: '[31m',
    green: '[32m',
} as const;

type ColorName = keyof typeof CODES;

function colorEnabled(stream: NodeJS.WriteStream = process.stdout): boolean {
    return Boolean(stream.isTTY) && !process.env.NO_COLOR;
}

function paint(text: string, color: ColorName, stream: NodeJS.WriteStream): string {
    if (!colorEnabled(stream)) {
        return text;
    }
    return `${CODES[color]}${text}${CODES.reset}`;
}

const ui = {
    accent: (text: string, stream?: NodeJS.WriteStream) =>
        paint(text, 'accent', stream ?? process.stdout),
    bold: (text: string, stream?: NodeJS.WriteStream) =>
        paint(text, 'bold', stream ?? process.stdout),
    dim: (text: string, stream?: NodeJS.WriteStream) =>
        paint(text, 'dim', stream ?? process.stdout),
};

/** Section heading, bold. */
export function heading(label: string, stream: NodeJS.WriteStream = process.stdout): string {
    return ui.bold(label, stream);
}

/**
 * Two-column aligned rows. Left column padded to the widest entry so summaries
 * line up. Returns the joined block.
 */
export function rows(entries: { left: string; right: string }[], indent = '  '): string {
    const width = entries.reduce((max, entry) => Math.max(max, entry.left.length), 0);
    return entries
        .map((entry) => `${indent}${entry.left.padEnd(width)}  ${entry.right}`)
        .join('\n');
}

/** Error block: `✗ message` plus one `  ↳ hint` line per hint, all on stderr. */
export function errorBlock(message: string, ...hints: string[]): string {
    const mark = paint('✗', 'red', process.stderr);
    const lines = [`${mark} ${message}`];
    for (const hint of hints) {
        lines.push(ui.dim(`  ↳ ${hint}`, process.stderr));
    }
    return lines.join('\n');
}
