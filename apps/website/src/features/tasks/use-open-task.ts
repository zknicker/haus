import type { Task } from '@haus/api';
import { useNavigate } from 'react-router-dom';
import { useServerContext } from '../servers/server-context.ts';
import { taskRoute } from '../servers/server-routes.ts';

export function useOpenTask() {
    const { server } = useServerContext();
    const navigate = useNavigate();
    return (task: Pick<Task, 'shortId'>) => navigate(taskRoute(server.slug, task.shortId));
}
