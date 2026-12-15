import assert from 'node:assert/strict';
import test from 'node:test';
import { recommendedPresets } from './connection-presets.ts';

test('one MerchBase recommendation remains available alongside legacy accounts', () => {
    const retired = [
        'rankwrangler',
        'merchbase-atlas',
        'handmade',
        'merchbase-fulfillment',
        'tmterminal',
        'factory',
    ];
    const legacy = recommendedPresets([
        { preset: 'merchbase', url: 'https://app.merchbase.co/mcp' },
    ]);
    assert.equal(
        legacy.some(({ id }) => retired.includes(id)),
        false
    );
    assert.deepEqual(
        legacy.filter(({ id }) => id === 'merchbase').map(({ name }) => name),
        ['MerchBase']
    );
    const installed = recommendedPresets([
        { preset: 'merchbase', url: 'https://mcp.merchbase.co/mcp' },
    ]);
    assert.equal(
        installed.some(({ id }) => id === 'merchbase'),
        false
    );
});

test('GitHub is set up under Haus → GitHub, never offered as a connection', () => {
    assert.equal(
        recommendedPresets([]).some((preset) => preset.id === 'github'),
        false
    );
});

test('Kittl is recommended until the Server has a Kittl account', () => {
    assert.deepEqual(
        recommendedPresets([]).find((preset) => preset.id === 'kittl'),
        {
            description: 'Create designs, generate images, and render product mockups.',
            id: 'kittl',
            name: 'Kittl',
        }
    );
    assert.equal(
        recommendedPresets([{ preset: 'kittl', url: 'https://mcp.kittl.com/mcp' }]).some(
            (preset) => preset.id === 'kittl'
        ),
        false
    );
});
