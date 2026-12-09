import { agentIssueSubscriptionInputSchema } from '@haus/api';
import type { FastifyInstance } from 'fastify';
import { setAgentIssueSubscription } from '../issues/issue-subscriptions.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentIssueWrite } from './issue-route-shell.ts';

export function registerAgentIssueSubscriptionRoute(app: FastifyInstance, db: HausDatabase) {
    agentIssueWrite(
        app,
        db,
        { body: agentIssueSubscriptionInputSchema, path: '/api/agent/issues/subscription' },
        (runner, input) =>
            setAgentIssueSubscription(db, {
                agentId: runner.agentId,
                code: input.code,
                serverId: runner.serverId,
                subscribed: input.subscribed,
            })
    );
}
