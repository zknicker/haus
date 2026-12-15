import { expect, test } from 'bun:test';
import { rankWranglerMcpUrl } from './amazon-products.ts';
import {
    availableChipKinds,
    type ChipSourceConnection,
    chipConnection,
} from './connection-chips.ts';

const rankWrangler = {
    connected: true,
    preset: 'rankwrangler',
    tools: ['rankwrangler_product', 'rankwrangler_search'],
    url: rankWranglerMcpUrl,
} satisfies ChipSourceConnection;

test('a connected RankWrangler with its product tool provides product chips', () => {
    expect(rankWranglerMcpUrl).toBe('https://rankwrangler.merchbase.co/mcp');
    expect(availableChipKinds([rankWrangler])).toEqual(['amazon-product']);
    expect(
        availableChipKinds([{ ...rankWrangler, url: 'https://rankwrangler-api.merchbase.co/mcp' }])
    ).toEqual([]);
});

test('RankWrangler without its product tool, signed out, or at another URL provides nothing', () => {
    for (const connection of [
        { ...rankWrangler, tools: ['rankwrangler_search'] },
        { ...rankWrangler, connected: false },
        { ...rankWrangler, url: 'https://example.com/mcp' },
    ]) {
        expect(availableChipKinds([connection])).toEqual([]);
    }
});

test('the chip connection is the first one that provides it', () => {
    const signedOut = { ...rankWrangler, connected: false, id: 'a' };
    const ready = { ...rankWrangler, id: 'b' };
    expect(chipConnection('amazon-product', [signedOut, ready])?.id).toBe('b');
    expect(chipConnection('amazon-product', [signedOut])).toBeUndefined();
});

test('only connected MerchBase accounts with RankWrangler product access provide chips', () => {
    const suite = {
        ...rankWrangler,
        preset: 'merchbase',
        url: 'https://mcp.merchbase.co/mcp',
    } satisfies ChipSourceConnection;
    expect(availableChipKinds([suite])).toEqual(['amazon-product']);
    expect(availableChipKinds([{ ...suite, tools: ['rankwrangler_search'] }])).toEqual([]);
    expect(availableChipKinds([{ ...suite, connected: false }])).toEqual([]);
    expect(availableChipKinds([{ ...suite, url: 'https://app.merchbase.co/mcp' }])).toEqual([]);
});
