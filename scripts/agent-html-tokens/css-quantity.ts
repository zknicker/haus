import { matchingParen } from './css-syntax.ts';

const PIXELS_PER_REM = 16;

export interface Quantity {
    amount: number;
    unit: string;
}

export function evaluate(expression: string) {
    return sum(expression.trim());
}

export const factor: (text: string) => Quantity | null = (text) => {
    const trimmed = text.trim();

    if (trimmed.startsWith('(')) {
        const close = matchingParen(trimmed, 0);

        return (
            close === trimmed.length - 1 ? sum(trimmed.slice(1, close)) : null
        ) satisfies Quantity | null;
    }

    const matched = /^(-?\d*\.?\d+)([a-z%]*)$/.exec(trimmed);

    return (
        matched ? { amount: Number.parseFloat(matched[1]), unit: matched[2] } : null
    ) satisfies Quantity | null;
};

export function pick(name: string, args: (Quantity | null)[]) {
    const first = args[0];

    if (args.length === 0 || first === null || args.some((arg) => arg?.unit !== first.unit)) {
        return null;
    }

    const amounts = args.map((arg) => (arg as Quantity).amount);

    return format({
        amount: name === 'min' ? Math.min(...amounts) : Math.max(...amounts),
        unit: first.unit,
    });
}

export function format(quantity: Quantity | null) {
    if (quantity === null) {
        return null;
    }

    const inPixels = quantity.unit === 'rem';
    const amount = inPixels ? quantity.amount * PIXELS_PER_REM : quantity.amount;
    const rounded = Number.parseFloat(amount.toFixed(6));

    return `${rounded}${inPixels ? 'px' : quantity.unit}`;
}

function sum(expression: string) {
    const terms = expression.split(/\s+(?=[+-]\s)/);
    let total = product(terms[0]);

    for (const term of terms.slice(1)) {
        const next = product(term.slice(1).trim());

        if (total === null || next === null || total.unit !== next.unit) {
            return null;
        }

        total = {
            amount: term.startsWith('-') ? total.amount - next.amount : total.amount + next.amount,
            unit: total.unit,
        };
    }

    return total;
}

function product(expression: string) {
    const parts = splitFactors(expression);
    let total = factor(parts[0]);

    for (let index = 1; index < parts.length; index += 2) {
        total = total === null ? null : apply(total, parts[index], factor(parts[index + 1] ?? ''));
    }

    return total;
}

function splitFactors(expression: string) {
    const parts: string[] = [];
    let depth = 0;
    let buffer = '';

    for (const char of expression) {
        if (char === '(') {
            depth += 1;
        }

        if (char === ')') {
            depth -= 1;
        }

        if (depth === 0 && (char === '*' || char === '/')) {
            parts.push(buffer.trim(), char);
            buffer = '';
            continue;
        }

        buffer += char;
    }

    parts.push(buffer.trim());

    return parts;
}

function apply(left: Quantity, operator: string, right: Quantity | null) {
    if (right === null) {
        return null;
    }

    if (operator === '/') {
        return (
            right.unit === '' && right.amount !== 0
                ? { amount: left.amount / right.amount, unit: left.unit }
                : null
        ) satisfies Quantity | null;
    }

    return (
        left.unit === '' || right.unit === ''
            ? { amount: left.amount * right.amount, unit: left.unit || right.unit }
            : null
    ) satisfies Quantity | null;
}
