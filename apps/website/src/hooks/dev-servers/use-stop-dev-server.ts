import { toast } from '@heroui/react';
import { hausTrpc } from '../../lib/haus-server.tsx';

export function useStopDevServer(task: { serverId: string; taskId: string }) {
    const utils = hausTrpc.useUtils();
    const { mutate } = hausTrpc.devServer.stop.useMutation({
        onError: (error, { port }) =>
            toast.danger(`Couldn’t stop localhost:${port}`, { description: error.message }),
        onSettled: () => utils.devServer.list.invalidate(task),
    });
    return (port: number, settled: () => void) => mutate({ ...task, port }, { onSettled: settled });
}
