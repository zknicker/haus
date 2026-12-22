import { toast } from '@heroui/react';
import { useQueryClient } from '@tanstack/react-query';
import { hasTypedText } from '../typed-text.ts';

export function useReloadWebsite() {
    const queryClient = useQueryClient();
    return () => {
        if (hasTypedText() || queryClient.isMutating() > 0) {
            toast.warning('Finish your changes before reloading', {
                description:
                    'Send or clear chat drafts, save editor changes, and wait for pending saves to finish.',
            });
            return;
        }
        window.location.reload();
    };
}
