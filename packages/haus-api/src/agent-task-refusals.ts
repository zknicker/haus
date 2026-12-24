import * as z from 'zod';

/**
 * Agent API refusal codes for Tasks as places. Each rides an
 * `AgentApiError` `code` and carries a message saying why and what to do.
 *
 * - `TASK_PROJECT_NOT_HOME`: a non-generalist Agent started a Task outside its
 *   home Project; work for that Project goes on its board as an Issue assigned to
 *   one of its Captains.
 * - `TASK_RECURRING_REMINDER`: a recurring reminder was set on a Task; only a
 *   one-time reminder may anchor on one.
 * - `TASK_PROJECT_ARCHIVED`: a Task was restored while its Project is archived.
 * - `TASK_NAME_CHOSEN`: an Agent renamed a Task whose name someone else chose, without `replace`.
 * - `TASK_SEND_NOT_CAPTAIN`: an agent messaged a Task that is not its Captain, its parent
 *   Task or a Captain @mentioned in it.
 * - `TASK_START_SCOPE`: a child start exceeded its parent’s scope.
 * - `TASK_START_DRAFT_NOT_FOUND`: `sendDraft` named a target with no saved held start.
 */
export const agentTaskRefusalCodes = [
    'TASK_PROJECT_NOT_HOME',
    'TASK_RECURRING_REMINDER',
    'TASK_PROJECT_ARCHIVED',
    'TASK_NAME_CHOSEN',
    'TASK_SEND_NOT_CAPTAIN',
    'TASK_START_SCOPE',
    'TASK_START_DRAFT_NOT_FOUND',
] as const;

export const agentTaskRefusalCodeSchema = z.enum(agentTaskRefusalCodes);

export type AgentTaskRefusalCode = z.infer<typeof agentTaskRefusalCodeSchema>;

/** A Task's target, `task:k3mq7xta`, as Agent receipts and inbox rows name it. */
export const TASK_TARGET_PATTERN = /^task:([0-9a-hjkmnp-tv-z]{8})$/u;

export function formatTaskTarget(shortId: string) {
    return `task:${shortId}`;
}
