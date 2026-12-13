import {
    normalizeThoughtLine,
    thoughtWordOverlap,
} from '../apps/server/src/server-agents/thought-novelty.ts';

export interface ThoughtEvalRules {
    banned?: string[];
    mentionsAny?: string[];
}

export const thoughtEvalMaxIOpeningShare = 1 / 3;
export const thoughtEvalTargetWords = 8;

export function checkThoughtPhrase(phrase: string, rules: ThoughtEvalRules = {}) {
    const problems: string[] = [];
    if (/\bright now\b/iu.test(phrase) || /\bnow$/iu.test(phrase.trim())) {
        problems.push('filler "now"');
    }
    const words = phrase.split(/\s+/u).filter(Boolean).length;
    if (words > thoughtEvalTargetWords) {
        problems.push(`${words} words`);
    }
    for (const banned of rules.banned ?? []) {
        if (containsWords(phrase, banned)) {
            problems.push(`banned "${banned}"`);
        }
    }
    if (rules.mentionsAny && !rules.mentionsAny.some((word) => containsWords(phrase, word))) {
        problems.push(`mentions none of ${rules.mentionsAny.join('/')}`);
    }
    return problems;
}

export function opensWithI(phrase: string) {
    return /^I(?:\b|['’])/u.test(phrase.trim());
}

function containsWords(phrase: string, words: string) {
    const escaped = words.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, 'iu').test(phrase);
}

export const thoughtEvalNearDuplicateOverlap = 0.6;

export type ThoughtRepeat = 'duplicate' | 'near-duplicate' | null;

export function thoughtRepeat(previous: string, next: string) {
    if (normalizeThoughtLine(previous) === normalizeThoughtLine(next)) {
        return 'duplicate' satisfies ThoughtRepeat;
    }
    return (
        thoughtWordOverlap(previous, next) >= thoughtEvalNearDuplicateOverlap
            ? 'near-duplicate'
            : null
    ) satisfies ThoughtRepeat;
}
