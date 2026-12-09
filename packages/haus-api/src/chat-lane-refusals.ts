import * as z from 'zod';

/**
 * Refusals for a Project's channel and Tasks, which belong to its home Captains (ADR 0067).
 * The App reads the code from a refused `chat.send` under `data.chatLane`; the Agent API sends
 * it as an `AgentApiError` `code`.
 *
 * - `MENTION_OUTSIDE_PROJECT`: a message in a Project's channel or Task @mentions a Captain homed
 *   in another Project. Cross-Project work goes through an Issue on that Project's board.
 * - `POST_OUTSIDE_PROJECT`: an Agent posted in another Project's channel or Task. Agents post only
 *   in their home Project, their own Captain chat, and `#all`.
 */
export const chatLaneRefusalCodeSchema = z.enum([
    'MENTION_OUTSIDE_PROJECT',
    'POST_OUTSIDE_PROJECT',
]);

export type ChatLaneRefusalCode = z.infer<typeof chatLaneRefusalCodeSchema>;

export const chatLaneRefusalDataKey = 'chatLane';
