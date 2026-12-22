import { toast } from '@heroui/react';
import { hausTrpc } from '../../lib/haus-server.tsx';

export function useGithubStartInstall(serverId: string, connectionId: string) {
    const mutation = hausTrpc.github.startInstall.useMutation();

    return {
        isPending: mutation.isPending,
        start: async () => {
            const popup = window.open('about:blank', '_blank');
            if (popup) {
                popup.opener = null;
            }
            try {
                const { url } = await mutation.mutateAsync({ connectionId, serverId });
                if (popup) {
                    popup.location.href = url;
                } else {
                    window.open(url, '_blank', 'noopener,noreferrer');
                }
            } catch (error) {
                popup?.close();
                toast.danger('Could not start the install', {
                    description: error instanceof Error ? error.message : 'Try again shortly.',
                });
            }
        },
    };
}
