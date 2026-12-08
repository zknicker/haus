import { afterAll, beforeAll, expect, test } from 'bun:test';
import { recordComputerInventory } from '../src/computers/record-inventory.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { recordRunEffectiveState } from '../src/server-agents/record-agent-effective-state.ts';
import { testSqlAgentHome } from './agent-home.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';

let harness: HausServerHarness;
let connection: HausConnection;

const computerId = 'cmp_jsonbtest0000000';
const agentId = 'agt_jsonbtest0000000';

beforeAll(async () => {
    harness = await startHausServerHarness();
    connection = await connectHausDatabase(harness.databaseUrl);
    await harness.sql`
        insert into users (id, auth_subject)
        values ('usr_jsonbtest000000', 'cf_jsonbtest')
    `;
    await harness.sql`
        insert into servers (id, slug, display_name)
        values ('srv_jsonbtest000000', 'jsonb-test', 'JSONB Test')
    `;
    await harness.sql`
        insert into server_memberships (id, server_id, user_id, role)
        values (
            'mem_jsonbtest000000',
            'srv_jsonbtest000000',
            'usr_jsonbtest000000',
            'owner'
        )
    `;
    await harness.sql`
        insert into computers (id, server_id, attached_by_user_id, credential_hash)
        values
            (
                ${computerId},
                'srv_jsonbtest000000',
                'usr_jsonbtest000000',
                ${'a'.repeat(64)}
            )
    `;
    await harness.sql`
        insert into agents (
            id,
            server_id,
            computer_id,
            display_name,
            handle,
            home_timezone,
            desired_runtime_id,
            desired_model_id, home_project_id)
        values
            (
                ${agentId},
                'srv_jsonbtest000000',
                ${computerId},
                'Cove',
                'jsonb-cove',
                'UTC',
                'codex',
                'gpt-5.6-sol',
            ${await testSqlAgentHome(harness.sql, 'srv_jsonbtest000000')}
            )
    `;
});

afterAll(async () => {
    await connection.close();
    await harness.close();
});

test('Drizzle writes JSONB values as objects and arrays instead of JSON strings', async () => {
    const inventory = {
        runtimes: [
            {
                id: 'codex',
                label: 'Codex',
                models: [{ id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol' }],
            },
        ],
    };
    await recordComputerInventory(connection.db, computerId, inventory);
    await recordRunEffectiveState(connection.db, {
        agentId,
        modelId: 'gpt-5.6-sol',
        reasoningEffort: 'high',
        runtimeId: 'codex',
    });
    const [types] = await harness.sql<
        {
            effective_missing: string;
            effective_reasoning_effort: string;
            reported_inventory: string;
        }[]
    >`
        select
            jsonb_typeof(agents.effective_missing) as effective_missing,
            agents.effective_reasoning_effort,
            jsonb_typeof(computers.reported_inventory) as reported_inventory
        from agents
        join computers on computers.id = agents.computer_id
        where agents.id = ${agentId}
    `;
    expect(types).toMatchObject({
        effective_missing: 'array',
        effective_reasoning_effort: 'high',
        reported_inventory: 'object',
    });
});
