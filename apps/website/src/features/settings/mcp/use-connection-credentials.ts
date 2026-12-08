import { isMcpBearerTokenPreset, type McpBearerTokenPreset } from '@haus/api';
import { useState } from 'react';
import { useConnectionHeadersUpdate } from '../../../hooks/servers/use-connection-headers-update.ts';
import { useConnectionPresetAdd } from '../../../hooks/servers/use-connection-preset-add.ts';
import { useConnectionTokenUpdate } from '../../../hooks/servers/use-connection-token-update.ts';
import { toConnectionView } from './connection-view.tsx';
import type { McpConnection } from './mcp-server-shared.ts';
import type { ConnectionSignIn } from './use-connection-sign-in.ts';

export type CredentialsEditor = 'account-token' | 'headers' | 'token' | 'skool' | 'account-skool';

type PendingCredentials =
    | { bearerToken: string; kind: 'token' }
    | { headers: Record<string, string>; kind: 'headers' };

export function useConnectionCredentials({
    connection,
    onAccountCreated,
    requestConfirmation,
    serverId,
    signIn,
}: {
    connection: McpConnection | null;
    onAccountCreated: (connection: McpConnection) => void;
    requestConfirmation: () => void;
    serverId: string;
    signIn: Pick<ConnectionSignIn, 'beginCreated'>;
}) {
    const addPreset = useConnectionPresetAdd(serverId);
    const replaceHeaders = useConnectionHeadersUpdate(serverId);
    const replaceToken = useConnectionTokenUpdate(serverId);
    const [editor, setEditor] = useState<CredentialsEditor | null>(null);
    const [pending, setPending] = useState<PendingCredentials | null>(null);
    const preset = connection?.preset ?? null;
    const tokenPreset: McpBearerTokenPreset | null = isMcpBearerTokenPreset(preset) ? preset : null;

    const save = async (credentials: PendingCredentials) => {
        if (!connection) {
            return;
        }
        const target = { connectionId: connection.id, serverId };
        await (credentials.kind === 'token'
            ? replaceToken.mutateAsync({ ...target, bearerToken: credentials.bearerToken })
            : replaceHeaders.mutateAsync({ ...target, headers: credentials.headers }));
    };
    const replace = async (credentials: PendingCredentials) => {
        if (connection && connection.projects.length > 0) {
            setPending(credentials);
            setEditor(null);
            requestConfirmation();
            return;
        }
        await save(credentials);
        setEditor(null);
    };

    return {
        addAccount: () => {
            if (!(connection && preset)) {
                return;
            }
            const name = `${connection.name} account`;
            if (preset === 'skool') {
                setEditor('account-skool');
            } else if (isMcpBearerTokenPreset(preset)) {
                setEditor('account-token');
            } else if (connection.auth === 'oauth') {
                signIn.beginCreated(
                    async () =>
                        toConnectionView(await addPreset.mutateAsync({ name, preset, serverId })),
                    onAccountCreated
                );
            } else {
                addPreset.mutate({ name, preset, serverId });
            }
        },
        closeEditor: () => setEditor(null),
        confirmPending: () => {
            if (pending) {
                void save(pending).catch(() => undefined);
            }
            setPending(null);
        },
        editor,
        editCredentials: () =>
            setEditor(preset === 'skool' ? 'skool' : tokenPreset ? 'token' : 'headers'),
        saveHeaders: (headers: Record<string, string>) => replace({ headers, kind: 'headers' }),
        saveToken: async (bearerToken: string) => {
            if (editor === 'account-token' && connection && tokenPreset) {
                await addPreset.mutateAsync({
                    bearerToken,
                    name: `${connection.name} account`,
                    preset: tokenPreset,
                    serverId,
                });
                setEditor(null);
                return;
            }
            await replace({ bearerToken, kind: 'token' });
        },
        saving: addPreset.isPending || replaceHeaders.isPending || replaceToken.isPending,
        tokenPreset,
    };
}
