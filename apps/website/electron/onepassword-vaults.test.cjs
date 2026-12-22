'use strict';

const { describe, expect, test } = require('bun:test');
const { filterVaults, listVaults } = require('./onepassword.cjs');

const vault = (id, name) => ({ id, name });
const agents = vault('zzzzzzzzzzzzzzzzzzzzzzzzz7', 'Agents');

describe('filterVaults', () => {
    test('drops vaults a service account cannot be granted and sorts by name', () => {
        expect(
            filterVaults([
                vault('zzzzzzzzzzzzzzzzzzzzzzzzz1', 'Shared'),
                vault('zzzzzzzzzzzzzzzzzzzzzzzzz2', 'Private'),
                vault('zzzzzzzzzzzzzzzzzzzzzzzzz3', 'Employee'),
                vault('zzzzzzzzzzzzzzzzzzzzzzzzz4', 'personal'),
                vault('zzzzzzzzzzzzzzzzzzzzzzzzz5', 'Infra: prod'),
                vault('NOT AN ID', 'Bad id'),
                { name: 'Missing id' },
                vault('zzzzzzzzzzzzzzzzzzzzzzzzz6', 'Haus Prototype'),
                agents,
            ])
        ).toEqual([agents, vault('zzzzzzzzzzzzzzzzzzzzzzzzz6', 'Haus Prototype')]);
    });
});

describe('listVaults', () => {
    test('uses the first signed-in account', async () => {
        const calls = [];
        const result = await listVaults((args) => {
            calls.push(args);
            return Promise.resolve(
                args[0] === 'account'
                    ? JSON.stringify([{ url: 'example.1password.com' }])
                    : JSON.stringify([agents])
            );
        });
        expect(result).toEqual({
            account: 'example.1password.com',
            status: 'ok',
            vaults: [agents],
        });
        expect(calls[1]).toEqual([
            'vault',
            'list',
            '--account',
            'example.1password.com',
            '--format',
            'json',
        ]);
    });

    test('explains a missing CLI and a disabled desktop integration', async () => {
        expect(
            await listVaults(() =>
                Promise.reject(Object.assign(new Error('x'), { code: 'ENOENT' }))
            )
        ).toMatchObject({ reason: 'op-missing', status: 'unavailable' });
        expect(
            await listVaults(() =>
                Promise.reject(
                    Object.assign(new Error('x'), {
                        stderr: '[ERROR] error initializing client: connecting to desktop app: ...',
                    })
                )
            )
        ).toMatchObject({ reason: 'integration-off', status: 'unavailable' });
    });
});
