import * as React from 'react';
import {
    commitFieldDraft,
    currentFieldDrafts,
    dropFieldDraft,
    readFieldDraft,
    subscribeFieldDraft,
    writeFieldDraft,
} from './field-drafts.ts';
import { useLeaving } from './use-leaving.ts';

export function useFieldDraft(key: string, saved: string) {
    const subscribe = React.useCallback(
        (listener: () => void) => subscribeFieldDraft(key, listener),
        [key]
    );
    const own = currentFieldDrafts();
    const read = () => readFieldDraft(key);
    const draft = React.useSyncExternalStore(subscribe, read, read);
    const revert = () => dropFieldDraft(key);
    useLeaving(key, () => {
        if (draft?.text === saved) {
            revert();
        }
    });

    return {
        change: (text: string) => writeFieldDraft(key, { text }, own),
        clearSent: (text: string) => {
            if (readFieldDraft(key)?.text === text) {
                revert();
            }
        },
        commit: (text: string, save: () => Promise<unknown>) => commitFieldDraft(key, text, save),
        draft,
        isEditing: draft !== undefined,
        revert,
        value: draft?.text ?? saved,
    };
}
