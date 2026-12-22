import type { ComputerVault, VaultUse } from '@haus/api';
import { useState } from 'react';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import { parseOnePasswordItemsReply } from '../../lib/desktop-onepassword.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';

export interface ComputerSecretsTarget {
    computerId: string;
    serverId: string;
}

export function canUseOnePassword() {
    return Boolean(getDesktopBridge()?.onePasswordVaults);
}

export function useComputerSecretsRefresh(target: ComputerSecretsTarget) {
    const utils = hausTrpc.useUtils();
    const [isListing, setIsListing] = useState(false);
    const mutation = hausTrpc.computerSecrets.refreshItems.useMutation({
        onSuccess: () => {
            void utils.computer.list.invalidate({ serverId: target.serverId });
        },
        trpc: { context: { skipBatch: true } },
    });

    const refresh = async (entry: ComputerVault, use?: VaultUse) => {
        const bridge = getDesktopBridge();
        if (!bridge?.onePasswordItems) {
            throw new Error('Open Haus for Mac to refresh 1Password items.');
        }
        setIsListing(true);
        try {
            const connection = { account: entry.account, vaultId: entry.vault.id };
            const reply =
                (use ?? entry.use) === 'browser'
                    ? { status: 'ok' as const, items: [], secondaryFields: [] }
                    : parseOnePasswordItemsReply(await bridge.onePasswordItems(connection));
            if (reply.status !== 'ok') {
                throw new Error(reply.message);
            }
            return await mutation.mutateAsync({
                ...target,
                items: reply.items,
                secondaryFields: reply.secondaryFields,
                vaultId: connection.vaultId,
                use,
            });
        } finally {
            setIsListing(false);
        }
    };

    return { isPending: isListing || mutation.isPending, refresh };
}

export function useComputerSecretsDisconnect(target: ComputerSecretsTarget) {
    const utils = hausTrpc.useUtils();
    return hausTrpc.computerSecrets.disconnect.useMutation({
        onSuccess: () => {
            void utils.computer.list.invalidate({ serverId: target.serverId });
        },
    });
}
