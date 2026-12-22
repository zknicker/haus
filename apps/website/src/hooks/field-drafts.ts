import { notifyManager } from '@tanstack/react-query';

export interface FieldDraft {
    base?: string;
    refusal?: Error;
    sending?: true;
    text: string;
}

let drafts = new Map<string, FieldDraft>();
const listeners = new Map<string, Set<() => void>>();

export function hasFieldDrafts() {
    return [...drafts.values()].some(({ text }) => text !== '');
}

export function currentFieldDrafts() {
    return drafts;
}

export function forgetFieldDrafts() {
    const forgotten = drafts;
    drafts = new Map();
    for (const key of forgotten.keys()) {
        emitChange(key);
    }
}

export function readFieldDraft(key: string) {
    return drafts.get(key);
}

export function writeFieldDraft(key: string, draft: FieldDraft, into = drafts) {
    if (into === drafts) {
        drafts.set(key, draft);
        emitChange(key);
    }
}

export function dropFieldDraft(key: string) {
    if (drafts.delete(key)) {
        emitChange(key);
    }
}

export async function commitFieldDraft(key: string, text: string, save: () => Promise<unknown>) {
    const own = drafts;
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
            writeFieldDraft(key, { refusal: refusal as Error, text }, own);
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
