import type { CreatedAgentSummary, Decision, HausAgentMessage } from '@haus/api';
import { and, eq, inArray } from 'drizzle-orm';
import { readDecisionBodiesForMessages } from '../decisions/decision-shape.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { serverMembershipsTable } from '../postgres/schema.ts';

type AgentMessageBodies = Pick<HausAgentMessage, 'agent_created' | 'decision'>;
type AgentMessageDecision = NonNullable<AgentMessageBodies['decision']>;

/** The typed Message bodies in the Agent API's own snake_case wire shape. */
export function agentMessageBodies(input: {
    createdAgent: CreatedAgentSummary | undefined;
    decision: AgentMessageDecision | undefined;
}): Partial<AgentMessageBodies> {
    return {
        ...(input.createdAgent ? { agent_created: createdAgentBody(input.createdAgent) } : {}),
        ...(input.decision ? { decision: input.decision } : {}),
    };
}

/** Each Decision Message's `decision` field, keyed by message id, with its addressee's handle. */
export async function readAgentMessageDecisions(
    db: Pick<HausDatabase, 'select'>,
    serverId: string,
    messageIds: string[]
) {
    const bodies = await readDecisionBodiesForMessages(db, serverId, messageIds);
    const decisions = [...bodies.entries()].flatMap(([messageId, body]) =>
        body.kind === 'decision' ? [{ decision: body.decision, messageId }] : []
    );
    const addresseeIds = [...new Set(decisions.map(({ decision }) => decision.addresseeUserId))];
    const members =
        addresseeIds.length === 0
            ? []
            : await db
                  .select({
                      handle: serverMembershipsTable.handle,
                      userId: serverMembershipsTable.userId,
                  })
                  .from(serverMembershipsTable)
                  .where(
                      and(
                          eq(serverMembershipsTable.serverId, serverId),
                          inArray(serverMembershipsTable.userId, addresseeIds)
                      )
                  );
    const handleById = new Map(members.map((member) => [member.userId, member.handle]));
    return new Map(
        decisions.map(({ decision, messageId }) => [
            messageId,
            decisionBody(decision, handleById.get(decision.addresseeUserId) ?? null),
        ])
    );
}

function decisionBody(decision: Decision, addresseeHandle: string | null): AgentMessageDecision {
    return {
        addressee_handle: addresseeHandle,
        answer_option_index: decision.status === 'answered' ? decision.answerOptionIndex : null,
        close_reason: decision.status === 'closed' ? decision.closeReason : null,
        due_at: decision.dueAt,
        evidence: decision.evidence,
        id: decision.id,
        options: decision.options,
        question: decision.question,
        recommended_index: decision.recommendedIndex,
        status: decision.status,
    };
}

function createdAgentBody(agent: CreatedAgentSummary): AgentMessageBodies['agent_created'] {
    return {
        agent_id: agent.agentId,
        description: agent.description,
        display_name: agent.displayName,
        handle: agent.handle,
        retired: agent.retired,
    };
}
