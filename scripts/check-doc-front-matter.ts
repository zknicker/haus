export const docFrontMatterLimits = {
    hintCount: 3,
    hintLength: 80,
    summaryLength: 120,
};

const unroutedDirectories = new Set(['archive', 'research']);
const sentenceBreak = /[.!?;]\s/;

export function isRoutedDocPath(path: string) {
    const segments = path.split('/');
    return (
        segments[0] === 'docs' &&
        path.endsWith('.md') &&
        segments.every((segment) => !segment.startsWith('.') && !unroutedDirectories.has(segment))
    );
}

export function inspectDocFrontMatter(path: string, content: string) {
    if (!content.startsWith('---\n')) {
        return [`${path}: starts without front matter`];
    }
    const end = content.indexOf('\n---', 3);
    if (end === -1) {
        return [`${path}: front matter is not closed`];
    }

    const block = content.slice(4, end);
    const parsed: unknown = Bun.YAML.parse(block);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return [`${path}: front matter is not a mapping`];
    }

    const fields = parsed as Record<string, unknown>;
    return [
        ...inspectSummary(path, fields.summary, block),
        ...inspectReadWhen(path, fields.read_when),
    ];
}

function inspectSummary(path: string, summary: unknown, block: string) {
    if (typeof summary !== 'string' || summary.trim() === '') {
        return [`${path}: summary is missing`];
    }
    if (!block.split('\n').includes(`summary: ${summary}`)) {
        return [`${path}: summary must be one unquoted line`];
    }

    const failures: string[] = [];
    if (summary.length > docFrontMatterLimits.summaryLength) {
        failures.push(
            `${path}: summary is ${summary.length} characters, limit ${docFrontMatterLimits.summaryLength}`
        );
    }
    if (!summary.endsWith('.') || sentenceBreak.test(summary)) {
        failures.push(`${path}: summary must be one sentence ending in a period`);
    }
    return failures;
}

function inspectReadWhen(path: string, readWhen: unknown) {
    if (!Array.isArray(readWhen) || readWhen.length === 0) {
        return [`${path}: read_when needs at least one hint`];
    }

    const failures: string[] = [];
    if (readWhen.length > docFrontMatterLimits.hintCount) {
        failures.push(
            `${path}: read_when has ${readWhen.length} hints, limit ${docFrontMatterLimits.hintCount}`
        );
    }
    for (const hint of readWhen) {
        if (typeof hint !== 'string' || hint.trim() === '') {
            failures.push(`${path}: read_when hint must be non-empty plain text`);
        } else if (hint.length > docFrontMatterLimits.hintLength) {
            failures.push(
                `${path}: read_when hint is ${hint.length} characters, limit ${docFrontMatterLimits.hintLength}: ${hint}`
            );
        }
    }
    return failures;
}

async function main() {
    const listed = Bun.spawnSync(['git', 'ls-files', '-co', '--exclude-standard', '-z', 'docs']);
    if (listed.exitCode !== 0) {
        throw new Error(new TextDecoder().decode(listed.stderr).trim() || 'git ls-files failed');
    }

    const paths = new TextDecoder().decode(listed.stdout).split('\0').filter(isRoutedDocPath);
    const failures: string[] = [];
    for (const path of paths) {
        const file = Bun.file(path);
        if (await file.exists()) {
            failures.push(...inspectDocFrontMatter(path, await file.text()));
        }
    }

    if (failures.length > 0) {
        console.error(
            `Doc front matter failed (see docs/docs-policy.md):\n\n${failures.sort().join('\n')}`
        );
        process.exitCode = 1;
        return;
    }
    console.log(`Doc front matter passed for ${paths.length} docs.`);
}

if (import.meta.main) {
    await main();
}
