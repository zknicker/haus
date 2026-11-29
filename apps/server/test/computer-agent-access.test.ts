import { afterAll, beforeAll, expect, test } from 'bun:test';
import { isAgentAllowedOn } from '../src/computer-access/agent-access.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import {
    type AgentAccessBoard,
    accessInput,
    startAgentAccessBoard,
} from './computer-agent-access.fixture.ts';
import { frameOfType } from './runner.fixture.ts';

let board: AgentAccessBoard;
let connection: HausConnection;

beforeAll(async () => {
    board = await startAgentAccessBoard('agent-access');
    connection = await connectHausDatabase(board.setup.harness.databaseUrl);
});

afterAll(async () => {
    await connection?.close();
    await board?.close();
});

test('a Device starts Private, and computer.list shows who may change its Access', async () => {
    const [mine] = await board.attacher.trpc.computer.list.query({
        serverId: board.setup.serverId,
    });
    expect(mine).toMatchObject({
        agentAccessScope: 'private',
        canChangeAgentAccess: true,
        canShareAgentAccess: true,
        id: board.laptopId,
    });
    const seen = await board.admin.trpc.computer.list.query({ serverId: board.setup.serverId });
    expect(seen.find((computer) => computer.id === board.laptopId)).toMatchObject({
        canChangeAgentAccess: true,
        canShareAgentAccess: false,
    });
});

test('a Private Device allows only Captains whose Machine it is; Shared allows every Captain', async () => {
    const studio = { ...accessInput(board), computerId: board.setup.computerId };
    expect(await isAgentAllowedOn(connection.db, studio)).toBe(true);
    expect(await isAgentAllowedOn(connection.db, accessInput(board))).toBe(false);
    expect(await isAgentAllowedOn(connection.db, accessInput(board, board.peerAgentId))).toBe(
        false
    );

    await setScope(board.attacher, 'shared');
    expect(await isAgentAllowedOn(connection.db, accessInput(board))).toBe(true);
    expect(await isAgentAllowedOn(connection.db, accessInput(board, board.peerAgentId))).toBe(true);
    await board.setup.harness
        .sql`update computers set agent_access_scope = 'private' where id = ${board.laptopId}`;
});

test('only the attacher makes a Device Shared; an Admin makes it Private and fences who it bars', async () => {
    await expect(setScope(board.admin, 'shared')).rejects.toThrow(
        'Only the person who attached this Device can make it Shared.'
    );

    await setScope(board.attacher, 'shared');
    const [mine] = await board.attacher.trpc.computer.list.query({
        serverId: board.setup.serverId,
    });
    expect(mine).toMatchObject({ agentAccessScope: 'shared', id: board.laptopId });

    await setScope(board.admin, 'private');
    await board.laptop.next(frameOfType('agent-fence', { agentId: board.peerAgentId }));
    await board.laptop.next(frameOfType('agent-fence', { agentId: board.setup.agentId }));
    expect(await isAgentAllowedOn(connection.db, accessInput(board))).toBe(false);
});

test('only the attacher turns computer use on; an Admin turns it off', async () => {
    const device = { computerId: board.laptopId, serverId: board.setup.serverId };
    await expect(
        board.admin.trpc.computer.setComputerUse.mutate({ ...device, enabled: true })
    ).rejects.toThrow('Only the person who attached this Device can turn computer use on.');
    const seen = await board.admin.trpc.computer.list.query({ serverId: board.setup.serverId });
    expect(seen.find((computer) => computer.id === board.laptopId)).toMatchObject({
        canChangeComputerUse: true,
        canEnableComputerUse: false,
    });

    await board.attacher.trpc.computer.setComputerUse.mutate({ ...device, enabled: true });
    await board.admin.trpc.computer.setComputerUse.mutate({ ...device, enabled: false });
    expect(
        await board.setup.harness.sql`
            select computer_use_enabled from computers where id = ${board.laptopId}
        `
    ).toEqual([{ computer_use_enabled: false }]);
});

test('an Admin creates an Agent on a Computer someone else attached only when it is Shared', async () => {
    const projects = await board.setup.owner.trpc.project.list.query({
        serverId: board.setup.serverId,
    });
    const create = (handle: string) =>
        board.admin.trpc.agent.create.mutate({
            computerId: board.setup.computerId,
            displayName: handle,
            handle,
            homeProjectId: projects[0]?.chatId ?? '',
            modelId: 'gpt-5.6-sol',
            reasoningEffort: 'high',
            runtimeId: 'codex',
            serverId: board.setup.serverId,
        });
    await expect(create('stray')).rejects.toThrow(
        'Only the person who attached that Computer can create an Agent on it, unless it is Shared.'
    );

    const adminUserId = board.setup.harness.humans.userIdForSubject('user_agent_access_cal');
    await board.setup.harness.sql`
        insert into channel_participants (server_id, chat_id, user_id)
        values (${board.setup.serverId}, ${projects[0]?.chatId ?? ''}, ${adminUserId})
        on conflict do nothing
    `;
    await board.setup.owner.trpc.computer.setAgentAccessScope.mutate({
        computerId: board.setup.computerId,
        scope: 'shared',
        serverId: board.setup.serverId,
    });
    expect((await create('welcome')).agent).toMatchObject({ computerId: board.setup.computerId });
});

async function setScope(client: AgentAccessBoard['attacher'], scope: 'private' | 'shared') {
    await client.trpc.computer.setAgentAccessScope.mutate({
        computerId: board.laptopId,
        scope,
        serverId: board.setup.serverId,
    });
}
