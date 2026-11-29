import * as React from 'react';
import { useTask } from '../../hooks/tasks/use-task.ts';
import { useServerContext } from '../servers/server-context.ts';
import { taskTabGone } from './captain-tabs-model.ts';
import { closeCaptainTaskTab } from './captain-tabs-store.ts';

export function TaskTabPrune({ captainId, shortId }: { captainId: string; shortId: string }) {
    const { server } = useServerContext();
    const read = useTask(server.id, { shortId });
    const gone = taskTabGone({
        errorCode: read.error?.data?.code ?? null,
        task: read.data ?? null,
    });
    React.useEffect(() => {
        if (gone) {
            closeCaptainTaskTab(captainId, shortId);
        }
    }, [captainId, gone, shortId]);
    return null;
}
