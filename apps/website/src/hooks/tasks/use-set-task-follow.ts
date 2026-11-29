import { useQueryClient } from '@tanstack/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { writeTaskFollow } from './task-cache.ts';

export function useSetTaskFollow() {
    const queryClient = useQueryClient();
    return hausTrpc.task.setFollow.useMutation({
        onSuccess: (result) => writeTaskFollow(queryClient, result),
    });
}
