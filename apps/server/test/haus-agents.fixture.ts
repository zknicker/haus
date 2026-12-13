import { afterAll, beforeAll } from 'bun:test';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { reportRunnerModels } from './runner.fixture.ts';

interface SuiteState {
    harness: HausServerHarness;
    owner: HausClient;
    member: HausClient;
    serverId: string;
    ownerUserId: string;
}

export const suiteState: SuiteState = {} as SuiteState;

export const credentialHash = 'a'.repeat(64);

export const otherCredentialHash = 'b'.repeat(64);

export const foreignCredentialHash = 'c'.repeat(64);

export const computerA = 'cmp_aaaaaaaaaaaaaaaa';

export const computerB = 'cmp_bbbbbbbbbbbbbbbb';

export const foreignComputer = 'cmp_cccccccccccccccc';

export const codexRuntime = {
    id: 'codex',
    label: 'Codex',
    models: [
        { id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol' },
        { id: 'gpt-5.6-terra', label: 'GPT-5.6 Terra' },
    ],
};

export async function insertComputer(
    computerServerId: string,
    computerId: string,
    hash: string,
    inventory: unknown
) {
    await suiteState.harness.sql`
        insert into computers (id, server_id, attached_by_user_id, credential_hash, reported_inventory, health)
        values (
            ${computerId},
            ${computerServerId},
            ${suiteState.ownerUserId},
            ${hash},
            ${inventory}::jsonb,
            'healthy'
        )
    `;
}

export async function signIn(subject: string) {
    const token = await suiteState.harness.humans.mintSessionToken(subject);
    return createHausClient(suiteState.harness, token);
}

export async function readUserId(subject: string) {
    const rows = (await suiteState.harness.sql`
        select id from users where auth_subject = ${subject}
    `) as { id: string }[];
    return rows[0].id;
}

export function registerSuiteLifecycle() {
    beforeAll(async () => {
        suiteState.harness = await startHausServerHarness();
        await reportRunnerModels(suiteState.harness, { runtimes: [codexRuntime] });
        suiteState.owner = await signIn('user_agent_owner');
        suiteState.member = await signIn('user_agent_member');

        const server = await suiteState.owner.trpc.server.create.mutate({
            displayName: 'Agent HQ',
            slug: 'agent-hq',
        });
        suiteState.serverId = server.id;
        suiteState.ownerUserId = await readUserId('user_agent_owner');
        await suiteState.member.trpc.server.create.mutate({
            displayName: 'Member Root',
            slug: 'member-root',
        });
        const memberUserId = await readUserId('user_agent_member');

        await suiteState.harness.sql`
        insert into server_memberships (id, server_id, user_id, role)
        values ('mem_agent_member', ${suiteState.serverId}, ${memberUserId}, 'member')
    `;

        const foreign = await suiteState.owner.trpc.server.create.mutate({
            displayName: 'Other',
            slug: 'other-hq',
        });

        await insertComputer(suiteState.serverId, computerA, credentialHash, {
            runtimes: [codexRuntime],
        });
        await insertComputer(suiteState.serverId, computerB, otherCredentialHash, {
            runtimes: [codexRuntime],
        });
        await insertComputer(foreign.id, foreignComputer, foreignCredentialHash, {
            runtimes: [codexRuntime],
        });
    });

    afterAll(async () => {
        suiteState.owner.close();
        suiteState.member.close();
        await suiteState.harness.close();
    });
}
