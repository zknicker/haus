import type { Cascade } from './css-cascade.ts';
import { evaluate, factor, format, pick } from './css-quantity.ts';
import { matchingParen, splitTop } from './css-syntax.ts';

const VAR_GUARD = 40;

export function expandVariables(value: string, cascade: Cascade, seen: Set<string>): string {
    let out = value;

    for (let guard = 0; guard < VAR_GUARD && out.includes('var('); guard += 1) {
        const start = out.indexOf('var(');
        const close = matchingParen(out, start + 3);

        if (close === null) {
            return out;
        }

        const [name, ...fallback] = splitTop(out.slice(start + 4, close), ',');

        if (seen.has(name)) {
            return out;
        }

        const declaration = cascade.get(name);
        const replacement = declaration
            ? expandVariables(declaration.value, cascade, new Set([...seen, name]))
            : fallback.join(', ').trim() || `UNRESOLVED(${name})`;

        out = out.slice(0, start) + replacement + out.slice(close + 1);
    }

    return out;
}

export function collapseCalc(value: string): string {
    let out = value;

    for (let guard = 0; guard < VAR_GUARD; guard += 1) {
        const start = innermostCalc(out);

        if (start === null) {
            return out;
        }

        const close = matchingParen(out, start + 4);

        if (close === null) {
            return out;
        }

        const folded = format(evaluate(out.slice(start + 5, close)));

        if (folded === null) {
            return out;
        }

        out = out.slice(0, start) + folded + out.slice(close + 1);
    }

    return out;
}

export function collapseRange(value: string): string {
    let out = value;

    for (let guard = 0; guard < VAR_GUARD; guard += 1) {
        const call = innermostRange(out);

        if (call === null) {
            return out;
        }

        const close = matchingParen(out, call.start + call.name.length);

        if (close === null) {
            return out;
        }

        const args = splitTop(out.slice(call.start + call.name.length + 1, close), ',').map(factor);
        const folded = pick(call.name, args);

        if (folded === null) {
            return out;
        }

        out = out.slice(0, call.start) + folded + out.slice(close + 1);
    }

    return out;
}

export function normalizeWhitespace(value: string): string {
    return value.replace(/\s+/g, ' ').trim();
}

function innermostCalc(value: string): number | null {
    const last = value.lastIndexOf('calc(');

    return last < 0 ? null : last;
}

function innermostRange(value: string): { name: string; start: number } | null {
    let found: { name: string; start: number } | null = null;

    for (const match of value.matchAll(/(?<![\w-])(min|max)\(/g)) {
        found = { name: match[1], start: match.index };
    }

    return found;
}
