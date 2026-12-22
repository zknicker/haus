interface StyleFile {
    content: string;
    path: string;
}

const appSource = 'apps/website/src';

const conventions = [
    {
        advice: 'use a --text-* step, so the Text size setting scales it',
        files: /\.css$/u,
        pattern: /font-size:\s*[\d.]+(?:px|rem)/gu,
    },
    {
        advice: 'use --focus-ring-width and --focus-ring-offset, so every focus ring matches',
        files: /\.css$/u,
        pattern: /[\d.]+px\s+(?:solid\s+)?var\(--focus\)/gu,
    },
    {
        advice: 'use --cursor-interactive; Haus keeps the arrow cursor on controls',
        files: /\.(?:css|tsx?)$/u,
        pattern: /cursor-pointer|cursor:\s*pointer/gu,
    },
];

export const exceptions: Record<string, string> = {
    'apps/website/src/features/advent/advent-calendar.css':
        'the number is painted on a door of fixed size',
    'apps/website/src/features/chats/reactions/reaction-stickers.css':
        'the emoji is drawn at 160px and scaled down',
};

export function evaluateAppStyles(files: StyleFile[], allowed = exceptions) {
    const failures: string[] = [];
    const used = new Set<string>();
    for (const { content, path } of files) {
        const source = content.replace(/\/\*[\s\S]*?\*\//gu, (comment) =>
            comment.replace(/[^\n]/gu, ' ')
        );
        for (const { advice, pattern } of conventions.filter((entry) => entry.files.test(path))) {
            for (const match of source.matchAll(pattern)) {
                if (path in allowed) {
                    used.add(path);
                    continue;
                }
                const line = source.slice(0, match.index).split('\n').length;
                failures.push(`${path}:${line}: "${match[0]}": ${advice}`);
            }
        }
    }
    for (const path of Object.keys(allowed)) {
        if (!used.has(path)) {
            failures.push(`${path}: no longer needs its exception; remove it`);
        }
    }
    return failures;
}

async function main() {
    const files: StyleFile[] = [];
    for await (const path of new Bun.Glob(`${appSource}/**/*.{css,ts,tsx}`).scan('.')) {
        if (!/\.(?:test|fixture)\.tsx?$/u.test(path)) {
            files.push({ content: await Bun.file(path).text(), path });
        }
    }
    const failures = evaluateAppStyles(files);
    if (failures.length > 0) {
        console.error(`App style check failed:\n\n${failures.join('\n')}`);
        process.exitCode = 1;
        return;
    }
    console.log(`App style check passed for ${files.length} files.`);
}

if (import.meta.main) {
    await main();
}
