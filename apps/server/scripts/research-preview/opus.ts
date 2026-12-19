import { mkdirSync } from 'node:fs';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { resolveModelConnection } from '../../src/model-connections/agent-model-connection.ts';
import { openCredential } from '../../src/model-connections/connection-credential.ts';
import type { HausDatabase } from '../../src/postgres/connection.ts';
import {
    agentsTable as agents,
    modelConnectionsTable as connections,
} from '../../src/postgres/schema.ts';
import { parseSecretsKey } from '../../src/secrets/sealed-secret.ts';
import type { AgentScope } from '../../src/server-mcp/project-grants.ts';
import instructions from './pilot.md' with { type: 'text' };
import { response } from './preview.ts';

const modelId = 'claude-opus-5-5';
export const pilotResponse = response.extend({
    proposals: z
        .array(
            response.shape.proposals.element.extend({
                timing: z.enum(['now', 'next']),
                sources: z.array(z.string()).min(1).max(6),
            })
        )
        .max(3),
});
const schema = z.toJSONSchema(pilotResponse, { target: 'draft-7' });
const result = z.object({
    structured_output: pilotResponse,
    is_error: z.literal(false),
    subtype: z.literal('success'),
    modelUsage: z.record(z.string(), z.unknown()),
    usage: z.object({ input_tokens: z.number(), output_tokens: z.number() }),
});

export function opus(db: HausDatabase, scope: AgentScope, directory: string) {
    const home = directory + '/research-home';
    mkdirSync(home, { recursive: true, mode: 0o700 });
    return async (packet: unknown) => {
        const credential = await assignedClaude(db, scope);
        const child = Bun.spawn(
            [
                '/opt/homebrew/bin/claude',
                '-p',
                '--no-session-persistence',
                '--setting-sources',
                '',
                '--strict-mcp-config',
                '--disable-slash-commands',
                '--tools',
                '',
                '--model',
                modelId,
                '--effort',
                'medium',
                '--output-format',
                'json',
                '--json-schema',
                JSON.stringify(schema),
                '--system-prompt',
                instructions,
            ],
            {
                cwd: home,
                env: {
                    HOME: home,
                    PATH: '/opt/homebrew/bin:/usr/bin:/bin',
                    CLAUDE_CONFIG_DIR: home + '/config',
                    CLAUDE_CODE_OAUTH_TOKEN: credential.token,
                    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
                },
                stdio: [Buffer.from(JSON.stringify(packet)), 'pipe', 'ignore'],
                timeout: 120000,
            }
        );
        const raw = await new Response(child.stdout).text();
        const code = await child.exited;
        if (code !== 0) {
            throw new Error('Opus review failed', { cause: code });
        }
        const output = result.parse(JSON.parse(raw));
        if (!Object.hasOwn(output.modelUsage, modelId)) {
            throw new Error('Unexpected model');
        }
        console.log(
            JSON.stringify({
                at: new Date(),
                modelId,
                input: output.usage.input_tokens,
                output: output.usage.output_tokens,
            })
        );
        return output.structured_output;
    };
}

async function assignedClaude(db: HausDatabase, scope: AgentScope) {
    const id = await resolveModelConnection(db, { ...scope, modelId });
    const key = process.env.HAUS_SECRETS_KEY;
    if (!id || !key) {
        throw new Error('Claude unavailable');
    }
    const [row] = await db
        .select({ credential: connections.sealedCredential })
        .from(connections)
        .innerJoin(agents, eq(agents.serverId, connections.serverId))
        .where(
            and(
                eq(connections.id, id),
                eq(connections.enabled, true),
                eq(connections.provider, 'claude'),
                eq(agents.id, scope.agentId),
                eq(agents.serverId, scope.serverId),
                eq(agents.desiredModelId, modelId)
            )
        );
    if (!row) {
        throw new Error('Captain no longer uses Opus');
    }
    const credential = openCredential(parseSecretsKey(key), row.credential);
    if (credential.kind !== 'setup-token') {
        throw new Error('Expected Claude connection');
    }
    return credential;
}
