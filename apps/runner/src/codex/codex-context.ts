import type { StandingContext } from '../turn/runtime-driver.ts';

const longestPart = /[^]{1,9000}/gu;

export function codexContext({ current }: StandingContext) {
    const { conversation, memory, rules } = current;
    return Object.fromEntries([
        ...parts('haus-conversation', conversation),
        ...(memory === null ? [] : endedParts('haus-memory', memory)),
        ...endedParts('haus-rules', rules),
    ]);
}

function endedParts(name: string, text: string | null) {
    const sent = parts(name, text);
    const end = `${name} ends before this part. Whatever this part or a later one said before no longer applies.`;
    return [...sent, part(name, sent.length, end)];
}

function parts(name: string, text: string | null) {
    return (text?.match(longestPart) ?? []).map((value, index) => part(name, index, value));
}

function part(name: string, index: number, value: string) {
    return contextPart(`${name}-${String(index + 1).padStart(2, '0')}`, value);
}

export function contextPart(name: string, value: string) {
    return [name, { kind: 'application', value }] as const;
}
