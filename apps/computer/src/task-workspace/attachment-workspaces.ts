import {
    type TaskWorkspaceChanged,
    type TaskWorkspaceResult,
    taskWorkspaceRequestSchema,
    taskWorkspaceResultSchema,
} from '@haus/api';
import { createTaskWorkspaces, type TaskWorkspaces } from './task-workspaces.ts';

const attachments = new Map<string, TaskWorkspaces>();

export function attachmentWorkspaces(input: {
    dataRoot: string;
    send(frame: unknown): boolean;
    serverId: string;
}) {
    const existing = attachments.get(input.serverId);
    if (existing) {
        return existing;
    }
    const created = createTaskWorkspaces({
        changed: (agentId) => {
            input.send({
                agentId,
                type: 'task-workspace-changed',
            } satisfies TaskWorkspaceChanged);
        },
        dataRoot: input.dataRoot,
        serverId: input.serverId,
    });
    attachments.set(input.serverId, created);
    return created;
}

export async function closeAttachmentWorkspaces(serverId: string) {
    const workspaces = attachments.get(serverId);
    await workspaces?.close().catch((cause: unknown) => {
        console.error(
            `Workspace runs of ${serverId} did not all end: ${cause instanceof Error ? cause.message : cause}`
        );
    });
}

export function handleTaskWorkspaceRequest(
    frame: unknown,
    input: {
        send(frame: unknown): boolean;
        track<T>(work: Promise<T>): Promise<T>;
        workspaces: Pick<TaskWorkspaces, 'answer'>;
    }
) {
    const parsed = taskWorkspaceRequestSchema.safeParse(frame);
    if (!parsed.success) {
        return false;
    }
    const { operation, requestId } = parsed.data;
    void input
        .track(
            input.workspaces.answer(operation).then((answer) => {
                const result = taskWorkspaceResultSchema.safeParse({
                    answer,
                    requestId,
                    type: 'task-workspace-result',
                } satisfies TaskWorkspaceResult);
                if (result.success) {
                    return input.send(result.data);
                }
                console.error(
                    `Task workspace request ${requestId} had an answer Haus cannot send: ${result.error.message}`
                );
                return input.send({
                    answer: {
                        error: 'Haus Computer could not read this workspace. Its log says why.',
                        kind: 'failed',
                    },
                    requestId,
                    type: 'task-workspace-result',
                } satisfies TaskWorkspaceResult);
            })
        )
        .catch((cause: unknown) => {
            console.error(
                `Task workspace request ${requestId} was not answered: ${cause instanceof Error ? cause.message : cause}`
            );
        });
    return true;
}
