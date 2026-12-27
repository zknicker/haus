import { hausTrpc } from '../../lib/haus-server.tsx';
import { withSaveErrorToast } from '../../lib/saving-toast.ts';

export function useRetryTaskCheckout(task: { serverId: string; taskId: string }) {
    const utils = hausTrpc.useUtils();
    const mutation = hausTrpc.task.retryCheckout.useMutation({
        onSuccess: () =>
            Promise.all([utils.task.get.invalidate(), utils.taskCheckout.list.invalidate(task)]),
    });
    return {
        isRetrying: mutation.isPending,
        retry: ({ withoutRepo }: { withoutRepo: boolean }) => {
            void withSaveErrorToast(() => mutation.mutateAsync({ ...task, withoutRepo })).catch(
                () => undefined
            );
        },
    };
}
