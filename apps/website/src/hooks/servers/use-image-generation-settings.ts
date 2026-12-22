import type { ImageGenerationProviderStatus } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { changeItem, shown, useInstantWrite } from '../../lib/instant-write.ts';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useImageGenerationSettings(serverId: string, { enabled = true } = {}) {
    return hausTrpc.imageGenerationSettings.get.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, enabled }
    );
}

export function useSetImageGenerationKey(serverId: string) {
    const utils = hausTrpc.useUtils();
    return hausTrpc.imageGenerationSettings.setKey.useMutation({
        onSuccess: () => utils.imageGenerationSettings.get.invalidate({ serverId }),
    });
}

export function useRemoveImageGenerationKey(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');

    return {
        error,
        removeKey: (provider: ImageGenerationProviderStatus['provider']) =>
            void write({
                field: 'key',
                record: `image-generation:${provider}`,
                send: () => client.imageGenerationSettings.removeKey.mutate({ provider, serverId }),
                shows: [
                    shown(hausTrpc.imageGenerationSettings.get, { serverId }, (settings) => ({
                        ...settings,
                        providers: changeItem(
                            settings.providers,
                            (status) => status.provider === provider,
                            (status) => ({ ...status, connected: false })
                        ),
                    })),
                ],
            }),
    };
}
