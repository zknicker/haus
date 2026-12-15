import { expect, test } from 'bun:test';
import type { ComputerUsePermissionState } from '@haus/api';
import { permissionSchedule } from './computer-report-schedule.ts';

test('setup checks through denial and unknown status until the selected permission is granted', async () => {
    let now = 0;
    let checks = 0;
    let screenRecording: ComputerUsePermissionState = 'denied';
    const schedule = permissionSchedule(
        async () => {
            checks += 1;
            return { installed: true, version: null, accessibility: 'granted', screenRecording };
        },
        () => now
    );
    expect(schedule.receive({ type: 'watch-permission', permission: 'other' })).toBe(false);
    await schedule.tick();
    expect(checks).toBe(0);
    expect(schedule.receive({ type: 'watch-permission', permission: 'screenRecording' })).toBe(
        true
    );
    for (const state of ['denied', 'unknown', 'granted'] as const) {
        now += 2000;
        screenRecording = state;
        await schedule.tick();
    }
    now += 2000;
    await schedule.tick();
    expect(checks).toBe(3);
    now += 60_000;
    await schedule.tick();
    expect(checks).toBe(4);
});

test('an abandoned guide returns to the ordinary one-minute cadence', async () => {
    let now = 0;
    let checks = 0;
    const schedule = permissionSchedule(
        async () => {
            checks += 1;
            return undefined;
        },
        () => now
    );
    schedule.receive({ type: 'watch-permission', permission: 'accessibility' });
    now = 118_000;
    await schedule.tick();
    now = 120_000;
    await schedule.tick();
    expect(checks).toBe(1);
    now = 178_000;
    await schedule.tick();
    expect(checks).toBe(2);
});
