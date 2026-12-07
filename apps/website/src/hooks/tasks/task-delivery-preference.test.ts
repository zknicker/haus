import { afterEach, expect, test } from 'bun:test';
import {
    getTaskDelivery,
    readTaskDelivery,
    setTaskDelivery,
    taskDeliveryOptions,
    taskDeliveryStorageKey,
} from './task-delivery-preference.ts';

afterEach(() => {
    setTaskDelivery('steer');
});

test('a working Task is steered until the person picks another delivery', () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null };

    expect(readTaskDelivery(storage)).toBe('steer');

    values.set(taskDeliveryStorageKey, 'interrupt');
    expect(readTaskDelivery(storage)).toBe('interrupt');

    values.set(taskDeliveryStorageKey, 'queue');
    expect(readTaskDelivery(storage)).toBe('queue');

    values.set(taskDeliveryStorageKey, 'shout');
    expect(readTaskDelivery(storage)).toBe('steer');
});

test('picking a delivery keeps it for every later send', () => {
    setTaskDelivery('queue');

    expect(getTaskDelivery()).toBe('queue');
});

test('the setting offers Steer first, then Interrupt and Queue', () => {
    expect(taskDeliveryOptions.map((option) => option.label)).toEqual([
        'Steer',
        'Interrupt',
        'Queue',
    ]);
});
