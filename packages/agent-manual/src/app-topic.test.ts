import { expect, test } from 'bun:test';
import type { AppPlace } from './app-place-model.ts';
import { renderAppPlace } from './app-topic.ts';

const place: AppPlace = {
    anchors: [],
    area: 'you',
    path: ['Settings', 'Profile', 'Timezone'],
    task: 'Change your timezone',
    who: 'anyone',
};

test('a place renders as one line with its path', () => {
    expect(renderAppPlace(place)).toBe('Change your timezone: Settings → Profile → Timezone.');
});

test('a place names a restricted role and appends its note', () => {
    expect(renderAppPlace({ ...place, note: 'Desktop App only.', who: 'owner' })).toBe(
        'Change your timezone: Settings → Profile → Timezone (Server Owner). Desktop App only.'
    );
});

test('a path ending in an ellipsis takes no period', () => {
    expect(renderAppPlace({ ...place, path: ['Settings', '…'] })).toBe(
        'Change your timezone: Settings → …'
    );
});
