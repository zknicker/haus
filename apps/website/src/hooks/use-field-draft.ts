import { notifyManager } from '@tanstack/react-query';
import * as React from 'react';

export function useFieldDraft(current: string) {
    const [draft, setDraft] = React.useState<string>();

    return {
        change: setDraft,
        commit: async (save: () => Promise<unknown>) => {
            const saving = save();
            notifyManager.schedule(() => setDraft(undefined));
            try {
                await saving;
            } catch {
                setDraft((later) => later ?? draft);
            }
        },
        isEditing: draft !== undefined,
        revert: () => setDraft(undefined),
        value: draft ?? current,
    };
}
