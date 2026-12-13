import * as React from 'react';

const storageKey = 'haus.notifications.needsYou';

export type NotificationPermissionState = 'default' | 'denied' | 'granted' | 'unsupported';

let enabled = readMessageNotificationsPreference();
const listeners = new Set<() => void>();

export function useMessageNotificationsPreference() {
    return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function setMessageNotificationsPreference(next: boolean) {
    enabled = next;
    try {
        window.localStorage.setItem(storageKey, next ? 'on' : 'off');
    } catch {
        return;
    } finally {
        for (const listener of listeners) {
            listener();
        }
    }
}

export function readMessageNotificationsPreference(
    storage: Pick<Storage, 'getItem'> | undefined = typeof window === 'undefined'
        ? undefined
        : window.localStorage
) {
    try {
        return storage?.getItem(storageKey) === 'on';
    } catch {
        return false;
    }
}

export function notificationPermission() {
    return (
        typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
    ) satisfies NotificationPermissionState;
}

export async function enableMessageNotifications() {
    if (typeof Notification === 'undefined') {
        return 'unsupported' satisfies NotificationPermissionState;
    }
    const permission =
        Notification.permission === 'default'
            ? await Notification.requestPermission()
            : Notification.permission;
    if (permission === 'granted') {
        setMessageNotificationsPreference(true);
    }
    return permission;
}

function getSnapshot() {
    return enabled;
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
