import * as React from 'react';
import * as z from 'zod';
import {
    type CaptainTabs,
    captainTabsSchema,
    closeTaskTab,
    noCaptainTabs,
    openTaskTab,
    selectCaptainTab,
} from './captain-tabs-model.ts';

const storageKey = 'haus.captainTabs.v1';
const storedSchema = z.record(z.string(), captainTabsSchema);

let tabsByCaptain: Readonly<Record<string, CaptainTabs>> = readStored();
const listeners = new Set<() => void>();

export function useCaptainTabs(captainId: string) {
    return React.useSyncExternalStore(
        subscribe,
        () => tabsByCaptain[captainId] ?? noCaptainTabs,
        () => noCaptainTabs
    );
}

export function showCaptainTaskTab(captainId: string, shortId: string) {
    write(captainId, openTaskTab(read(captainId), shortId));
}

export function selectCaptainChatTab(captainId: string, key: string) {
    write(captainId, selectCaptainTab(read(captainId), key));
}

export function closeCaptainTaskTab(captainId: string, shortId: string) {
    write(captainId, closeTaskTab(read(captainId), shortId));
}

function read(captainId: string) {
    return tabsByCaptain[captainId] ?? noCaptainTabs;
}

function write(captainId: string, next: CaptainTabs) {
    if (next === read(captainId)) {
        return;
    }
    tabsByCaptain = { ...tabsByCaptain, [captainId]: next };
    window.localStorage.setItem(storageKey, JSON.stringify(tabsByCaptain));
    for (const listener of listeners) {
        listener();
    }
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

function readStored() {
    if (typeof window === 'undefined') {
        return {};
    }
    const raw = window.localStorage.getItem(storageKey);
    if (raw === null) {
        return {};
    }
    const parsed = storedSchema.safeParse(parseJson(raw));
    return parsed.success ? parsed.data : {};
}

function parseJson(raw: string) {
    try {
        return JSON.parse(raw);
    } catch {
        return null;
    }
}
