import { Button, toast } from '@heroui/react';
import { useSendToTask } from '../../hooks/pull-requests/use-send-to-task.ts';
import { useServerContext } from '../servers/server-context.ts';
import type { owningTask } from './pull-request-model.ts';

export type OwningTask = NonNullable<ReturnType<typeof owningTask>>;

export function SendToTaskButton({ message, task }: { message: string; task: OwningTask }) {
    const { server } = useServerContext();
    const { isPending, isSent, send } = useSendToTask({
        chatId: task.chatId,
        serverId: server.id,
    });
    return (
        <Button
            isDisabled={isSent}
            isPending={isPending}
            onPress={() => send(message, () => toast.danger('Could not send it to the Task'))}
            size="sm"
            variant="ghost"
        >
            {isSent ? 'Sent to Task' : 'Send to Task'}
        </Button>
    );
}
