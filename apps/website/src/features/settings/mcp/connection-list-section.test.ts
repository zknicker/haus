import { expect, test } from 'bun:test';
import { connectionAccountLabel, listedConnections } from './connection-list-section.tsx';

test('GitHub is not listed among connections', () => {
    expect(
        listedConnections([
            { id: 'mcp_github', preset: 'github' },
            { id: 'mcp_x', preset: 'x' },
            { id: 'mcp_custom', preset: null },
        ]).map((connection) => connection.id)
    ).toEqual(['mcp_x', 'mcp_custom']);
});

test('an account label that only repeats the connection name is not shown', () => {
    expect(connectionAccountLabel({ accountLabel: 'atlas', builtIn: false, name: 'Atlas' })).toBe(
        'Custom'
    );
    expect(
        connectionAccountLabel({ accountLabel: 'atlas', builtIn: false, name: 'MerchBase Atlas' })
    ).toBe('Custom');
    expect(
        connectionAccountLabel({ accountLabel: 'handmade', builtIn: true, name: 'Handmade' })
    ).toBe('Built in');
});

test('a real account label names the account', () => {
    expect(
        connectionAccountLabel({ accountLabel: 'zach@example.com', builtIn: true, name: 'Gmail' })
    ).toBe('zach@example.com');
});
