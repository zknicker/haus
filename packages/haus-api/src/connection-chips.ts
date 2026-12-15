import * as z from 'zod';
import { merchBaseMcpUrl, rankWranglerMcpUrl } from './amazon-products.ts';
import type { McpConnection } from './mcp.ts';

/** Every chat chip a connection can add. */
export const connectionChipKindSchema = z.enum(['amazon-product']);
export type ConnectionChipKind = z.infer<typeof connectionChipKindSchema>;

/** The connection fields that decide whether it provides a chip. */
export type ChipSourceConnection = Pick<McpConnection, 'connected' | 'preset' | 'tools' | 'url'>;

/**
 * A chip a connection adds to chat. `provides` is the one check the App's
 * chip gate, the Server's chip reads, and the Agent's start facts share.
 */
export interface ConnectionChip {
    description: string;
    kind: ConnectionChipKind;
    provides: (connection: ChipSourceConnection) => boolean;
    title: string;
}

export const rankWranglerProductTool = 'rankwrangler_product';

const chipsByKind: Record<ConnectionChipKind, Omit<ConnectionChip, 'kind'>> = {
    'amazon-product': {
        description: 'Amazon ASINs and product links in chat become product chips with a preview.',
        provides: (connection) =>
            connection.connected &&
            (connection.url === merchBaseMcpUrl || connection.url === rankWranglerMcpUrl) &&
            connection.tools.includes(rankWranglerProductTool),
        title: 'Product chips',
    },
};

export const connectionChips: readonly ConnectionChip[] = connectionChipKindSchema.options.map(
    (kind) => ({ ...chipsByKind[kind], kind })
);

/** The first connection that provides this chip, if any. */
export function chipConnection<Connection extends ChipSourceConnection>(
    kind: ConnectionChipKind,
    connections: readonly Connection[]
) {
    return connections.find(chipsByKind[kind].provides);
}

/** The chips a Server's connections provide, in declaration order. */
export function availableChipKinds(connections: readonly ChipSourceConnection[]) {
    return connectionChipKindSchema.options.filter(
        (kind) => chipConnection(kind, connections) !== undefined
    );
}
