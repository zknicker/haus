import type { McpPreset } from './mcp.ts';

export interface ConnectionPreset {
    description: string;
    id: McpPreset;
    name: string;
}

export const connectionPresets: readonly ConnectionPreset[] = [
    {
        description: 'Explore crypto prices, DEX pools, and token charts. Free, no API key.',
        id: 'coingecko',
        name: 'CoinGecko',
    },
    {
        description: 'Search mail, read threads, manage labels, draft and send messages.',
        id: 'gmail',
        name: 'Gmail',
    },
    {
        description: 'Read and schedule events on your Google calendars.',
        id: 'google-calendar',
        name: 'Google Calendar',
    },
    {
        description:
            'Preview Amazon products in chat and manage designs, listings, sales, and fulfillment.',
        id: 'merchbase',
        name: 'MerchBase',
    },
    {
        description: 'Manage DNS, Workers, and other Cloudflare services.',
        id: 'cloudflare',
        name: 'Cloudflare',
    },
    {
        description: 'Create designs, generate images, and render product mockups.',
        id: 'kittl',
        name: 'Kittl',
    },
    {
        description: 'Search and read public posts on X.',
        id: 'x',
        name: 'X',
    },
    {
        description: 'Read your Skool communities, posts, and classroom courses.',
        id: 'skool',
        name: 'Skool',
    },
];
