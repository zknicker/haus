import * as z from 'zod';
import { createdAgentSummarySchema } from './agent-creation.ts';
import { decisionReplySchema, decisionSchema } from './decision-shared.ts';

export const messageBodyKinds = ['text', 'agent-created', 'decision', 'decision-reply'] as const;

export type MessageBodyKind = (typeof messageBodyKinds)[number];

/**
 * The Server-validated typed body one Message carries (ADR 0025). `text` is
 * every ordinary Message; `agent-created`, `decision`, and `decision-reply`
 * project the Server record their Message anchors. Unknown kinds do not exist
 * on the wire — a client that has not learned a kind degrades through the
 * Message `content`.
 */
export const messageBodySchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('text') }).strict(),
    z.object({ agent: createdAgentSummarySchema, kind: z.literal('agent-created') }).strict(),
    z.object({ decision: decisionSchema, kind: z.literal('decision') }).strict(),
    z.object({ kind: z.literal('decision-reply'), reply: decisionReplySchema }).strict(),
]);

export type MessageBody = z.infer<typeof messageBodySchema>;
