import { toast } from '@heroui/react';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';

export function useGithubStartInstall(serverId: string, connectionId: string) {
    const utils = hausTrpc.useUtils();
    const mutation = hausTrpc.github.startInstall.useMutation();
    const [awaitingReturn, setAwaitingReturn] = React.useState(false);

    React.useEffect(() => {
        if (!awaitingReturn) {
            return;
        }
        const refresh = () => {
            setAwaitingReturn(false);
            void utils.github.installations.invalidate({ connectionId, serverId });
            void utils.github.installCandidates.invalidate({ connectionId, serverId });
        };
        window.addEventListener('focus', refresh);
        return () => window.removeEventListener('focus', refresh);
    }, [awaitingReturn, connectionId, serverId, utils]);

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
                setAwaitingReturn(true);
            } catch (error) {
                popup?.close();
                toast.danger('Could not start the install', {
                    description: error instanceof Error ? error.message : 'Try again shortly.',
                });
            }
        },
    };
}
