import { type TaskDeliveryMode, taskDeliveryModes } from '@haus/api';
import * as React from 'react';

export const taskDeliveryOptions: ReadonlyArray<{
    description: string;
    id: TaskDeliveryMode;
    label: string;
}> = [
    { description: 'Reaches it at its next step', id: 'steer', label: 'Steer' },
    { description: 'Stops the current turn', id: 'interrupt', label: 'Interrupt' },
    { description: 'Waits for the turn to end', id: 'queue', label: 'Queue' },
];

const storageKey = 'haus.tasks.delivery';

let taskDelivery = readTaskDelivery();
const listeners = new Set<() => void>();

export function useTaskDelivery() {
    return React.useSyncExternalStore(subscribe, getTaskDelivery, getTaskDelivery);
}

export function getTaskDelivery() {
    return taskDelivery;
}

export function setTaskDelivery(next: TaskDeliveryMode) {
    taskDelivery = next;
    if (typeof window !== 'undefined') {
        window.localStorage.setItem(storageKey, next);
    }
    for (const listener of listeners) {
        listener();
    }
}

export function parseTaskDelivery(value: unknown) {
    return taskDeliveryModes.find((mode) => mode === value) ?? null;
}

export function readTaskDelivery(
    storage: Pick<Storage, 'getItem'> | undefined = typeof window === 'undefined'
        ? undefined
        : window.localStorage
) {
    return parseTaskDelivery(storage?.getItem(storageKey)) ?? 'steer';
}

export const taskDeliveryStorageKey = storageKey;

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
