import { expect, test } from 'bun:test';
import { addableDevices, defaultDeviceId, deviceReachNotice } from './add-repo-devices.ts';

function computer(input: {
    attachedByCurrentUser?: boolean;
    health?: string;
    id: string;
    name: string;
    scope?: 'private' | 'shared';
}) {
    return {
        agentAccessScope: input.scope ?? 'private',
        attachedByCurrentUser: input.attachedByCurrentUser ?? true,
        health: input.health ?? 'healthy',
        id: input.id,
        name: input.name,
        operatingSystem: 'darwin',
    } as never;
}

test('only Devices the viewer attached can take a folder', () => {
    const devices = addableDevices([
        computer({ id: 'cmp_mine', name: 'MacBook Pro' }),
        computer({ attachedByCurrentUser: false, id: 'cmp_theirs', name: 'Mac mini' }),
        computer({ health: 'offline', id: 'cmp_off', name: 'Studio' }),
    ]);

    expect(devices).toEqual([
        { id: 'cmp_mine', isOnline: true, name: 'MacBook Pro' },
        { id: 'cmp_off', isOnline: false, name: 'Studio' },
    ]);
});

test('the add flow starts on this Mac, else the first online Device', () => {
    const devices = [
        { id: 'cmp_off', isOnline: false, name: 'Studio' },
        { id: 'cmp_mini', isOnline: true, name: 'Mac mini' },
        { id: 'cmp_mbp', isOnline: true, name: 'MacBook Pro' },
    ];

    expect(defaultDeviceId(devices, 'cmp_mbp')).toBe('cmp_mbp');
    expect(defaultDeviceId(devices, null)).toBe('cmp_mini');
    expect(defaultDeviceId(devices, 'cmp_elsewhere')).toBe('cmp_mini');
    expect(defaultDeviceId([devices[0] as never], null)).toBe('cmp_off');
    expect(defaultDeviceId([], 'cmp_mbp')).toBeNull();
});

test('after an add, one line says when no Captain reaches the Device', () => {
    const lonely = computer({ id: 'cmp_1', name: 'MacBook Pro' });

    expect(deviceReachNotice(lonely, [])).toBe('No Captains can reach MacBook Pro yet.');
    expect(deviceReachNotice(lonely, [{ computerId: 'cmp_1' }] as never)).toBeNull();
    const shared = computer({ id: 'cmp_1', name: 'MacBook Pro', scope: 'shared' });
    expect(deviceReachNotice(shared, [{ computerId: 'cmp_2' }] as never)).toBeNull();
    expect(deviceReachNotice(shared, [])).toBe('No Captains can reach MacBook Pro yet.');
});
