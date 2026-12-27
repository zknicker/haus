import { TRPCError } from '@trpc/server';
import { AttachmentAssociationError } from '../../attachments/message-attachments.ts';
import { ChatArchivedError, ChatNotFoundError } from '../../chats/chat-access.ts';
import { ChatLaneRefusalError } from '../../chats/chat-lane-errors.ts';
import { ProjectArchivedError, ProjectNotFoundError } from '../../projects/project-errors.ts';
import { publishRealtime } from '../../realtime/topic.ts';
import { memberTaskActor } from '../../tasks/task-actor.ts';
import {
    TaskConflictError,
    TaskInvariantError,
    TaskNotFoundError,
    TaskProjectArchivedError,
} from '../../tasks/task-errors.ts';
import { readTask } from '../../tasks/task-read.ts';
import { announceTaskSessions } from '../../tasks/task-session.ts';
import type { TaskWriteResult } from '../../tasks/task-write-result.ts';
import type { HausUser } from '../../users/haus-user.ts';
import type { HausContext } from '../context.ts';
import { memberProcedure } from '../server/procedure.ts';

export const taskProcedure = memberProcedure.use(async ({ next }) => {
    const result = await next();
    if (result.ok) {
        return result;
    }
    throw toTaskError(result.error.cause) ?? result.error;
});

export async function commitTaskWrite(
    ctx: Pick<
        HausContext,
        | 'agentDelivery'
        | 'computerConnections'
        | 'hausDb'
        | 'invocations'
        | 'postCommitWork'
        | 'runnerLink'
    > & {
        member: HausUser | null;
    },
    result: TaskWriteResult
) {
    publishRealtime(result.events);
    announceTaskSessions(
        { invocations: ctx.invocations, runner: ctx.runnerLink },
        result.sessions ?? []
    );
    void ctx.postCommitWork.wakeAgents(ctx.agentDelivery, result.wakes);
    const { id, serverId } = result.task;
    return { task: await readTask(ctx.hausDb, serverId, id, memberTaskActor(ctx.member)) };
}

function toTaskError(cause: unknown) {
    if (cause instanceof TaskNotFoundError) {
        return new TRPCError({ cause, code: 'NOT_FOUND', message: cause.message });
    }
    if (cause instanceof TaskConflictError) {
        return new TRPCError({ cause, code: 'CONFLICT', message: cause.message });
    }
    if (cause instanceof TaskInvariantError || cause instanceof AttachmentAssociationError) {
        return new TRPCError({ cause, code: 'BAD_REQUEST', message: cause.message });
    }
    if (cause instanceof TaskProjectArchivedError) {
        return new TRPCError({ cause, code: 'CONFLICT', message: cause.message });
    }
    if (cause instanceof ChatNotFoundError || cause instanceof ProjectNotFoundError) {
        return new TRPCError({ cause, code: 'NOT_FOUND', message: cause.message });
    }
    if (cause instanceof ChatArchivedError || cause instanceof ProjectArchivedError) {
        return new TRPCError({ cause, code: 'CONFLICT', message: cause.message });
    }
    if (cause instanceof ChatLaneRefusalError) {
        return new TRPCError({ cause, code: 'FORBIDDEN', message: cause.message });
    }
    return null;
}
