import { maxComputerVaults, type ComputerVault, type VaultUse } from '@haus/api';
import { toast, Separator } from '@heroui/react';
import { useState } from 'react';
import {
    canUseOnePassword,
    useComputerSecretsDisconnect,
    useComputerSecretsRefresh,
    type ComputerSecretsTarget,
} from '../../hooks/servers/use-computer-secrets.ts';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { useOnePasswordConnect } from '../../hooks/servers/use-onepassword-connect.ts';
import { useServerList } from '../../hooks/servers/use-server-list.ts';
import { secretsCapabilityView } from './secrets-capability-model.ts';
import { SecretsCapabilityRow, VaultRow } from './secrets-capability-row.tsx';
import { SecretsConnectDialog } from './secrets-connect-dialog.tsx';
import { SecretsDisconnectDialog } from './secrets-disconnect-dialog.tsx';
import { EditVaultDialog } from './vault-uses.tsx';

export function SecretsCapability({ computerId, serverId }: ComputerSecretsTarget) {
    const target = { computerId, serverId };
    const computer = useComputers(serverId).data?.find((candidate) => candidate.id === computerId);
    const owner = useServerList().data?.some(
        (server) => server.id === serverId && server.role === 'owner'
    );
    const computerName = computer?.name ?? 'this device';
    const vaults = computer?.reportedInventory?.onePassword?.vaults;
    const flow = useOnePasswordConnect(target, computerName);
    const offline = !computer || computer.health === 'offline';
    const view = secretsCapabilityView({
        canUseOnePassword: canUseOnePassword(),
        isOffline: offline,
        status: vaults ? 'empty' : null,
    });
    const add = () => {
        void flow.start(vaults?.map((v) => v.vault.id) ?? []);
    };
    return (
        <>
            <SecretsCapabilityRow
                count={vaults?.length ?? 0}
                detail={view.statusLabel}
                onConnect={
                    owner && view.canConnect && vaults && vaults.length < maxComputerVaults
                        ? add
                        : undefined
                }
            />
            {vaults?.map((entry) => (
                <ConnectedVault
                    computerName={computerName}
                    entry={entry}
                    key={entry.vault.id}
                    target={target}
                    readOnly={!owner || offline}
                />
            ))}
            {flow.state.step !== 'idle' ? (
                <SecretsConnectDialog
                    computerName={computerName}
                    onClose={flow.reset}
                    onConnect={flow.connect}
                    onRetry={add}
                    state={flow.state}
                />
            ) : null}
        </>
    );
}

function ConnectedVault({
    entry,
    target,
    computerName,
    readOnly,
}: {
    entry: ComputerVault;
    target: ComputerSecretsTarget;
    computerName: string;
    readOnly: boolean;
}) {
    const refresh = useComputerSecretsRefresh(target);
    const disconnect = useComputerSecretsDisconnect(target);
    const [dialog, setDialog] = useState<'edit' | 'disconnect' | null>(null);
    const view = secretsCapabilityView({
        canUseOnePassword: canUseOnePassword(),
        isOffline: readOnly,
        status: entry,
    });
    const { vault, serviceAccountName } = entry;
    const update = async (use?: VaultUse) => {
        try {
            await refresh.refresh(entry, use);
            setDialog(null);
            toast.success(use ? 'Vault access updated' : '1Password items refreshed');
        } catch (error) {
            toast.danger('Couldn’t update the vault', {
                description: error instanceof Error ? error.message : 'Try again.',
            });
        }
    };
    const remove = async () => {
        try {
            await disconnect.mutateAsync({ ...target, vaultId: vault.id });
            setDialog(null);
            toast.success(`Disconnected “${vault.name}”`, {
                description: `Delete the service account “${serviceAccountName}” on 1password.com to finish.`,
            });
        } catch (error) {
            toast.danger('Couldn’t disconnect the vault', {
                description: error instanceof Error ? error.message : 'Try again.',
            });
        }
    };
    return (
        <>
            <Separator />
            <VaultRow
                name={vault.name}
                view={view}
                isBusy={refresh.isPending || disconnect.isPending}
                onEdit={() => setDialog('edit')}
                onDisconnect={() => setDialog('disconnect')}
                onRefresh={() => void update()}
            />
            {dialog === 'edit' ? (
                <EditVaultDialog
                    name={vault.name}
                    initialUse={entry.use}
                    onSave={update}
                    onClose={() => setDialog(null)}
                    isPending={refresh.isPending}
                />
            ) : null}
            {dialog === 'disconnect' ? (
                <SecretsDisconnectDialog
                    computerName={computerName}
                    vaultName={vault.name}
                    isOpen
                    isPending={disconnect.isPending}
                    onClose={() => setDialog(null)}
                    onDisconnect={remove}
                    serviceAccountName={serviceAccountName}
                />
            ) : null}
        </>
    );
}
