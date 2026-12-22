import type { VaultUse, OnePasswordVault } from '@haus/api';
import { useRef, useState } from 'react';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import {
    parseOnePasswordConnectReply,
    parseOnePasswordVaultsReply,
} from '../../lib/desktop-onepassword.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import type { ComputerSecretsTarget } from './use-computer-secrets.ts';

export type OnePasswordConnectStep =
    | { step: 'idle' }
    | { step: 'approving' }
    | { step: 'choosing'; account: string; vaults: OnePasswordVault[] }
    | { step: 'creating'; vault: OnePasswordVault }
    | { step: 'connected'; vault: OnePasswordVault }
    | { step: 'failed'; message: string };

export function useOnePasswordConnect(target: ComputerSecretsTarget, computerName: string) {
    const utils = hausTrpc.useUtils();
    const [state, setState] = useState<OnePasswordConnectStep>({ step: 'idle' });
    const attempt = useRef(0);

    const start = async (connected: readonly string[]) => {
        const bridge = getDesktopBridge();
        const run = ++attempt.current;
        if (!bridge?.onePasswordVaults) {
            setState({ message: 'Open Haus for Mac to connect 1Password.', step: 'failed' });
            return;
        }
        setState({ step: 'approving' });
        const reply = await bridge
            .onePasswordVaults()
            .then(parseOnePasswordVaultsReply)
            .catch(() => ({
                status: 'unavailable' as const,
                message: 'Could not list 1Password vaults.',
            }));
        if (run !== attempt.current) {
            return;
        }
        const available =
            reply.status === 'ok' ? reply.vaults.filter((v) => !connected.includes(v.id)) : [];
        if (reply.status !== 'ok') {
            setState({ message: reply.message, step: 'failed' });
        } else if (available.length === 0) {
            setState({
                message: 'No more eligible vaults. Create a new vault in 1Password first.',
                step: 'failed',
            });
        } else {
            setState({ account: reply.account, step: 'choosing', vaults: available });
        }
    };

    const connect = async (account: string, vault: OnePasswordVault, use: VaultUse) => {
        const bridge = getDesktopBridge();
        const run = ++attempt.current;
        if (!bridge?.onePasswordCreateServiceAccount) {
            return;
        }
        setState({ step: 'creating', vault });
        const reply = await bridge
            .onePasswordCreateServiceAccount({ account, computerName, vault, use })
            .then(parseOnePasswordConnectReply)
            .catch(() => ({
                status: 'unavailable' as const,
                message: 'Could not create the 1Password service account.',
            }));
        if (reply.status !== 'ok') {
            setState({ message: reply.message, step: 'failed' });
            return;
        }
        try {
            await utils.client.computerSecrets.connect.mutate(
                {
                    ...target,
                    account,
                    items: reply.items,
                    use,
                    secondaryFields: reply.secondaryFields,
                    serviceAccountName: reply.serviceAccountName,
                    token: reply.token,
                    vault,
                },
                { context: { skipBatch: true } }
            );
            void utils.computer.list.invalidate({ serverId: target.serverId });
            if (run === attempt.current) {
                setState({ vault, step: 'connected' });
            }
        } catch (error) {
            setState({
                message: `${errorMessage(error)} The service account “${reply.serviceAccountName}” was created. Delete it on 1password.com if the vault did not connect.`,
                step: 'failed',
            });
        }
    };

    const reset = () => {
        attempt.current += 1;
        setState({ step: 'idle' });
    };

    return { connect, reset, start, state };
}

function errorMessage(error: unknown) {
    return error instanceof Error ? error.message : 'Could not deliver the token to the device.';
}
