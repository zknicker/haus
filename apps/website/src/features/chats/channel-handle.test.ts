import { expect, test } from 'bun:test';
import {
    channelNameIssue,
    dashSpaces,
    isValidChannelHandle,
    projectNameIssue,
} from './channel-handle.ts';

test('accepts handles the runtime accepts', () => {
    expect(isValidChannelHandle('planning')).toBe(true);
    expect(isValidChannelHandle('launches-2026')).toBe(true);
    expect(isValidChannelHandle('a_b')).toBe(true);
    expect(isValidChannelHandle('a'.repeat(32))).toBe(true);
});

test('rejects spaces, leading punctuation, and over-long handles', () => {
    expect(isValidChannelHandle('new channel')).toBe(false);
    expect(isValidChannelHandle('-planning')).toBe(false);
    expect(isValidChannelHandle('#planning')).toBe(false);
    expect(isValidChannelHandle('')).toBe(false);
    expect(isValidChannelHandle('a'.repeat(33))).toBe(false);
});

test('stays silent until an invalid name is actually typed', () => {
    expect(channelNameIssue('')).toBeNull();
    expect(channelNameIssue('   ')).toBeNull();
    expect(channelNameIssue(' planning ')).toBeNull();
    expect(channelNameIssue('new channel')).toStartWith('Channel names are single handles');
    expect(projectNameIssue('new project')).toStartWith('Project names are single handles');
});

test('a name typed with spaces becomes one handle', () => {
    expect(dashSpaces('Q4 prep')).toBe('Q4-prep');
    expect(dashSpaces('  Q4   prep')).toBe('Q4-prep');
    expect(channelNameIssue(dashSpaces('Q4 prep'))).toBeNull();
});
