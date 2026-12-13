import type { AmazonProductIdentity } from '@haus/api';
import { useQuery } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import type { RenderedChipAvailability } from '../../hooks/servers/use-connection-chip.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { type AmazonProductLookup, amazonProductLookupState } from './amazon-product-lookup.ts';
import {
    AmazonProductTemporaryError,
    amazonProductRecoveryMs,
    amazonProductRetryDelay,
    retryAmazonProduct,
} from './amazon-product-retry.ts';

const unbatched = { context: { skipBatch: true } };

export function useAmazonProduct(
    serverId: string,
    product: AmazonProductIdentity,
    chip: RenderedChipAvailability,
    previewOpen: boolean
) {
    const utils = hausTrpc.useUtils();
    const connected = chip === 'available';
    const input = { serverId, ...product };
    const summary = useQuery({
        ...queryPolicy.localConfig,
        enabled: connected,
        queryFn: async () => {
            const result = await utils.client.mcp.amazonProduct.query(input, unbatched);
            if (result?.status === 'temporarilyUnavailable') {
                throw new AmazonProductTemporaryError(result.retryAfterSeconds);
            }
            return result;
        },
        queryKey: getQueryKey(hausTrpc.mcp.amazonProduct, input, 'query'),
        refetchInterval: (query) => {
            const { data, errorUpdateCount } = query.state;
            return data === undefined && errorUpdateCount > 0 && previewOpen
                ? amazonProductRecoveryMs
                : false;
        },
        retry: retryAmazonProduct,
        retryDelay: amazonProductRetryDelay,
    });
    if (chip === 'error') {
        return { status: 'temporarilyUnavailable' } satisfies AmazonProductLookup;
    }
    if (chip === 'loading') {
        return { status: 'loading' } satisfies AmazonProductLookup;
    }
    const state = amazonProductLookupState(summary);
    return (
        state.status === 'found' ? { status: 'ready', product: state.product } : state
    ) satisfies AmazonProductLookup;
}
