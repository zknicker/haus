import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useImageGenerationSettings(serverId: string) {
    return hausTrpc.imageGenerationSettings.get.useQuery({ serverId }, queryPolicy.syncedSnapshot);
}

export function useSetImageGenerationKey(serverId: string) {
    const utils = hausTrpc.useUtils();
    return hausTrpc.imageGenerationSettings.setKey.useMutation({
        onSuccess: () => utils.imageGenerationSettings.get.invalidate({ serverId }),
    });
}

export function useRemoveImageGenerationKey(serverId: string) {
    const utils = hausTrpc.useUtils();
    return hausTrpc.imageGenerationSettings.removeKey.useMutation({
        onSuccess: () => utils.imageGenerationSettings.get.invalidate({ serverId }),
    });
}
