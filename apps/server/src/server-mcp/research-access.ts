import { createHash } from 'node:crypto';
import type { HausDatabase } from '../postgres/connection.ts';
import { readGrantedConnections } from './agent-access.ts';
import { McpDeniedError } from './errors.ts';
import { googleReader } from './google-read.ts';
import type { AgentScope } from './project-grants.ts';

export async function researchAccess(db: HausDatabase, scope: AgentScope) {
    const connections = await readGrantedConnections(db, scope);
    const signal = AbortSignal.timeout(240000);
    const connect = (service: 'gmail' | 'google-calendar') => {
        const matches = connections.filter((c) => c.preset === service);
        if (matches.length !== 1) {
            throw new McpDeniedError('The pilot requires one granted ' + service + ' account.');
        }
        return googleReader(db, scope, matches[0].id, service, signal);
    };
    const gmail = await connect('gmail');
    const calendar = await connect('google-calendar');
    if (gmail.operator !== calendar.operator) {
        throw new McpDeniedError('Google connections belong to different operators.');
    }
    const binding = createHash('sha256')
        .update(
            JSON.stringify([
                { agentId: scope.agentId, serverId: scope.serverId },
                gmail.binding,
                calendar.binding,
            ])
        )
        .digest('hex');
    return { binding, gmail, calendar, operator: gmail.operator };
}
