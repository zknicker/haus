import { readFileSync } from 'node:fs';

export type Scheme = 'dark' | 'light';

export interface Declaration {
    order: number;
    rank: number;
    value: string;
}

export type Cascade = Map<string, Declaration>;

const DARK_SELECTORS = ['.dark', '[data-theme="dark"]', "[data-theme='dark']"];

const LIGHT_SELECTORS = [
    '.light',
    '.default',
    '[data-theme="light"]',
    "[data-theme='light']",
    '[data-theme="default"]',
    "[data-theme='default']",
];

export function collectCascade(sources: string[], scheme: Scheme): Cascade {
    const cascade: Cascade = new Map();
    let order = 0;

    for (const source of sources) {
        const css = stripComments(readFileSync(source, 'utf8'));

        for (const entry of readDeclarations(css)) {
            const rank = matchRank(entry.selector, entry.containers, scheme);

            if (rank === null) {
                continue;
            }

            order += 1;
            const previous = cascade.get(entry.name);
            const wins =
                previous === undefined ||
                rank > previous.rank ||
                (rank === previous.rank && order > previous.order);

            if (wins) {
                cascade.set(entry.name, { order, rank, value: entry.value });
            }
        }
    }

    return cascade;
}

interface Entry {
    containers: string[];
    name: string;
    selector: string;
    value: string;
}

function* readDeclarations(css: string): Generator<Entry> {
    const stack: string[] = [];
    let buffer = '';

    for (const char of css) {
        if (char === '{') {
            stack.push(buffer.trim());
            buffer = '';
            continue;
        }

        if (char === '}') {
            stack.pop();
            buffer = '';
            continue;
        }

        if (char !== ';') {
            buffer += char;
            continue;
        }

        const declaration = buffer.trim();
        buffer = '';
        const separator = declaration.indexOf(':');

        if (separator < 0 || !declaration.startsWith('--')) {
            continue;
        }

        yield {
            containers: stack.slice(0, -1),
            name: declaration.slice(0, separator).trim(),
            selector: stack.at(-1) ?? '',
            value: declaration.slice(separator + 1).trim(),
        };
    }
}

function matchRank(selector: string, containers: string[], scheme: Scheme): number | null {
    const conditional = containers.some(
        (container) => container.startsWith('@supports') || container.startsWith('@media')
    );

    if (conditional) {
        return null;
    }

    if (selector.startsWith('@theme')) {
        return 0;
    }

    if (selector.startsWith('@')) {
        return null;
    }

    const wanted = scheme === 'dark' ? DARK_SELECTORS : LIGHT_SELECTORS;
    const other = scheme === 'dark' ? LIGHT_SELECTORS : DARK_SELECTORS;
    const ranks = selector
        .split(',')
        .map((part) => partRank(part.trim(), wanted, other))
        .filter((rank) => rank !== null);

    return ranks.length === 0 ? null : Math.max(...ranks);
}

const ROOT_SELECTORS = [':root', ':host'];

const NEGATION = /:not\(([^()]*)\)/g;

function partRank(part: string, wanted: string[], other: string[]) {
    if (hasCombinator(part)) {
        return null;
    }

    const negated = [...part.matchAll(NEGATION)].map((match) => match[1] ?? '');
    const positive = part.replace(NEGATION, '');
    const negatesOther = (inner: string) => other.some((candidate) => inner.includes(candidate));

    if (!negated.every(negatesOther) || other.some((candidate) => positive.includes(candidate))) {
        return null;
    }

    const residue = [...wanted, ...ROOT_SELECTORS]
        .reduce((rest, token) => rest.split(token).join(''), positive)
        .replace(/[()]/g, '');

    if (residue.length > 0) {
        return null;
    }

    const themed = negated.length > 0 || wanted.some((candidate) => positive.includes(candidate));

    return themed ? 1 : 0;
}

function hasCombinator(part: string): boolean {
    let depth = 0;

    for (const char of part) {
        if (char === '(' || char === '[') {
            depth += 1;
        } else if (char === ')' || char === ']') {
            depth -= 1;
        } else if (depth === 0 && /[\s>+~]/.test(char)) {
            return true;
        }
    }

    return false;
}

function stripComments(css: string): string {
    return css.replace(/\/\*[\s\S]*?\*\//g, '');
}
