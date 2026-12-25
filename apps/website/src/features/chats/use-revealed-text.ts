import * as React from 'react';
import { useViewShown } from '../../hooks/desktop-panes/view-shown.ts';
import { useMediaQuery } from '../../hooks/use-media-query.ts';

const defaultCatchUpWindowMs = 650;
const defaultMaxRevealCharsPerFrame = 12;
const defaultMaxRevealCharsPerSecond = 540;

interface RevealedTextOptions {
    catchUpWindowMs?: number;
    enabled: boolean;
    maxCharsPerFrame?: number;
    maxCharsPerSecond?: number;
    revealKey?: string;
}

interface RevealStepInput {
    carriedChars: number;
    catchUpWindowMs?: number;
    elapsedMs: number;
    maxCharsPerFrame?: number;
    maxCharsPerSecond?: number;
    remaining: number;
}

export function useRevealedText(text: string, options: RevealedTextOptions | boolean) {
    const revealOptions = normalizeRevealOptions(options);
    const shouldReduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
    const catchUpWindowMs = revealOptions.catchUpWindowMs ?? defaultCatchUpWindowMs;
    const maxCharsPerFrame = revealOptions.maxCharsPerFrame ?? defaultMaxRevealCharsPerFrame;
    const maxCharsPerSecond = revealOptions.maxCharsPerSecond ?? defaultMaxRevealCharsPerSecond;
    const revealKey = revealOptions.revealKey ?? 'default';
    const [revealed, setRevealed] = React.useState(() => ({
        key: revealKey,
        length: revealOptions.enabled ? 0 : text.length,
        text,
    }));
    const viewShown = useViewShown();
    const visibleLength = shouldReduceMotion
        ? text.length
        : settledLength(revealed, { enabled: revealOptions.enabled, key: revealKey, text });
    if (revealed.text !== text || revealed.key !== revealKey || revealed.length !== visibleLength) {
        setRevealed({ key: revealKey, length: visibleLength, text });
    }
    const readVisibleLength = React.useEffectEvent(() => visibleLength);

    React.useEffect(() => {
        const targetLength = text.length;
        let current = readVisibleLength();
        if (shouldReduceMotion || current >= targetLength) {
            return;
        }

        const showLength = (length: number) => {
            current = length;
            setRevealed((latest) =>
                latest.key === revealKey && latest.text === text ? { ...latest, length } : latest
            );
        };
        let frame = 0;
        let lastFrameAt = performance.now();
        let carriedChars = 0;

        const reveal = (now: number) => {
            const elapsedMs = Math.max(0, now - lastFrameAt);
            lastFrameAt = now;

            if (!viewShown.isShown()) {
                showLength(targetLength);
                return;
            }

            const nextStep = getRevealStep({
                carriedChars,
                catchUpWindowMs,
                elapsedMs,
                maxCharsPerFrame,
                maxCharsPerSecond,
                remaining: targetLength - current,
            });

            carriedChars = nextStep.carriedChars;

            if (nextStep.step > 0) {
                showLength(Math.min(targetLength, current + nextStep.step));
            }

            if (current < targetLength) {
                frame = requestAnimationFrame(reveal);
            }
        };

        frame = requestAnimationFrame(reveal);

        return () => cancelAnimationFrame(frame);
    }, [
        catchUpWindowMs,
        maxCharsPerFrame,
        maxCharsPerSecond,
        revealKey,
        shouldReduceMotion,
        text,
        viewShown,
    ]);

    return text.slice(0, Math.min(visibleLength, text.length));
}

function settledLength(
    revealed: { key: string; length: number; text: string },
    next: { enabled: boolean; key: string; text: string }
) {
    if (revealed.key !== next.key) {
        return next.enabled ? 0 : next.text.length;
    }
    if (next.text.startsWith(revealed.text.slice(0, revealed.length))) {
        return revealed.length;
    }
    return getReplacementVisibleLength({
        next: next.text,
        previous: revealed.text,
        previousVisibleLength: revealed.length,
    });
}

export function getRevealStep({
    carriedChars,
    catchUpWindowMs = defaultCatchUpWindowMs,
    elapsedMs,
    maxCharsPerFrame = defaultMaxRevealCharsPerFrame,
    maxCharsPerSecond = defaultMaxRevealCharsPerSecond,
    remaining,
}: RevealStepInput) {
    if (remaining <= 0 || elapsedMs <= 0 || maxCharsPerSecond <= 0) {
        return { carriedChars, step: 0 };
    }

    const nextCarriedChars = carriedChars + (elapsedMs * maxCharsPerSecond) / 1000;
    const budgetedChars = Math.floor(nextCarriedChars);

    if (budgetedChars <= 0) {
        return { carriedChars: nextCarriedChars, step: 0 };
    }

    const catchUpStep = Math.max(
        1,
        Math.ceil(remaining * Math.min(1, elapsedMs / catchUpWindowMs))
    );
    const frameStep = Math.max(1, Math.floor(maxCharsPerFrame));
    const step = Math.min(remaining, budgetedChars, catchUpStep, frameStep);

    return {
        carriedChars: nextCarriedChars - step,
        step,
    };
}

function normalizeRevealOptions(options: RevealedTextOptions | boolean) {
    return (
        typeof options === 'boolean' ? { enabled: options } : options
    ) satisfies RevealedTextOptions;
}

export function commonPrefixLength(left: string, right: string) {
    const limit = Math.min(left.length, right.length);
    let index = 0;

    while (index < limit && left[index] === right[index]) {
        index += 1;
    }

    return index;
}

export function getReplacementVisibleLength({
    next,
    previous,
    previousVisibleLength,
}: {
    next: string;
    previous: string;
    previousVisibleLength: number;
}) {
    const visiblePrevious = previous.slice(0, Math.min(previousVisibleLength, previous.length));
    const rawPrefixLength = Math.min(commonPrefixLength(previous, next), next.length);
    const semanticPrefix = stripRevealFormatting(visiblePrevious);

    if (semanticPrefix.length === 0 || !startsWithRevealSemanticPrefix(next, semanticPrefix)) {
        return rawPrefixLength;
    }

    return getIndexAfterRevealSemanticPrefix(next, semanticPrefix) ?? rawPrefixLength;
}

function startsWithRevealSemanticPrefix(text: string, semanticPrefix: string) {
    return getIndexAfterRevealSemanticPrefix(text, semanticPrefix) !== null;
}

function getIndexAfterRevealSemanticPrefix(text: string, semanticPrefix: string) {
    let semanticIndex = 0;

    for (let index = 0; index < text.length; index += 1) {
        const character = text[index] ?? '';

        if (isRevealFormattingCharacter(character)) {
            continue;
        }

        if (character !== semanticPrefix[semanticIndex]) {
            return null;
        }

        semanticIndex += 1;

        if (semanticIndex === semanticPrefix.length) {
            return index + 1;
        }
    }

    return semanticIndex === semanticPrefix.length ? text.length : null;
}

function stripRevealFormatting(text: string) {
    let result = '';

    for (const character of text) {
        if (!isRevealFormattingCharacter(character)) {
            result += character;
        }
    }

    return result;
}

function isRevealFormattingCharacter(character: string) {
    return /[\s\p{P}]/u.test(character);
}
