import type * as React from 'react';
import { readFieldDraft } from './field-drafts.ts';
import { useFieldDraft } from './use-field-draft.ts';
import { useLeaving } from './use-leaving.ts';

interface SavedField {
    draftKey: string;
    invalid?: (text: string) => string | null | undefined;
    mayBeEmpty?: boolean;
    normalize?: (typed: string) => string;
    save: (value: string) => Promise<unknown>;
    saved: string;
    suggested?: string;
}

export function useSavedField({
    draftKey,
    invalid,
    mayBeEmpty = false,
    normalize = asTyped,
    save,
    saved,
    suggested = '',
}: SavedField) {
    const { change, commit, draft, revert } = useFieldDraft(draftKey, saved);
    const resting = saved || suggested;
    const value = draft?.text ?? resting;
    const error = invalid?.(value) ?? draft?.refusal?.message ?? null;

    const settle = (text: string) => {
        const next = text.trim();
        if (next === saved || !(next || mayBeEmpty)) {
            revert();
        } else if (!invalid?.(text)) {
            void commit(text, () => save(next));
        }
    };
    const leave = (key: string) => {
        const left = readFieldDraft(key);
        if (left && !(left.sending || left.refusal)) {
            settle(left.text);
        }
    };
    useLeaving(draftKey, leave);

    return {
        error,
        field: {
            isInvalid: error !== null,
            onBlur: () => leave(draftKey),
            onChange: (typed: string) => change(normalize(typed)),
            value,
        },
        input: {
            onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
                if (event.nativeEvent.isComposing) {
                    return;
                }
                if (event.key === 'Enter') {
                    if (!draft?.sending) {
                        settle(value);
                    }
                    event.currentTarget.blur();
                } else if (event.key === 'Escape') {
                    if (value !== resting || draft?.refusal) {
                        event.stopPropagation();
                    }
                    revert();
                }
            },
        },
        value,
    };
}

function asTyped(typed: string) {
    return typed;
}
