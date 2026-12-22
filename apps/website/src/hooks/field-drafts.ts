import { notifyManager } from '@tanstack/react-query';

export interface FieldDraft {
    refusal?: Error;
    sending?: true;
    text: string;
}

const drafts = new Map<string, FieldDraft>();
const listeners = new Map<string, Set<() => void>>();

export function hasFieldDrafts() {
    return [...drafts.values()].some(({ text }) => text !== '');
}

export function readFieldDraft(key: string) {
    return drafts.get(key);
}

export function writeFieldDraft(key: string, draft: FieldDraft) {
    drafts.set(key, draft);
    emitChange(key);
}

export function dropFieldDraft(key: string) {
    if (drafts.delete(key)) {
        emitChange(key);
    }
}

export async function commitFieldDraft(key: string, text: string, save: () => Promise<unknown>) {
    const sent: FieldDraft = { sending: true, text };
    writeFieldDraft(key, sent);
    const saving = save();
    notifyManager.schedule(() => {
        if (readFieldDraft(key) === sent) {
            dropFieldDraft(key);
        }
    });
    try {
        await saving;
    } catch (refusal) {
        const later = readFieldDraft(key);
        if (!later || later === sent) {
            writeFieldDraft(key, { refusal: refusal as Error, text });
        }
    }
}

export function subscribeFieldDraft(key: string, listener: () => void) {
    const keyListeners = listeners.get(key) ?? new Set<() => void>();
    keyListeners.add(listener);
    listeners.set(key, keyListeners);
    return () => {
        keyListeners.delete(listener);
        if (keyListeners.size === 0) {
            listeners.delete(key);
        }
    };
}

function emitChange(key: string) {
    for (const listener of listeners.get(key) ?? []) {
        listener();
    }
}
