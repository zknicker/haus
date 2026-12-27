import * as z from 'zod';

/**
 * Refusals for who may be mentioned in, or post to, a channel or a Task.
 * The App reads the code from a refused `chat.send` under `data.chatLane`; the Agent API sends
 * it as an `AgentApiError` `code`.
 *
 * - `MENTION_OUTSIDE_CHANNEL`: a message in a channel @mentions someone who is not a member.
 * - `POST_OUTSIDE_CHANNEL`: someone posted in a channel they are not a member of.
 * - `MENTION_OUTSIDE_PROJECT`: a message in a Task @mentions a Captain homed in another Project.
 * - `POST_OUTSIDE_PROJECT`: an Agent posted in another Project's Task.
 */
export const chatLaneRefusalCodeSchema = z.enum([
    'MENTION_OUTSIDE_CHANNEL',
    'MENTION_OUTSIDE_PROJECT',
    'POST_OUTSIDE_CHANNEL',
    'POST_OUTSIDE_PROJECT',
]);

export type ChatLaneRefusalCode = z.infer<typeof chatLaneRefusalCodeSchema>;

export const chatLaneRefusalDataKey = 'chatLane';
