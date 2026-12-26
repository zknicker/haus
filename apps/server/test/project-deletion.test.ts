import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeTestRuntime } from '@haus/effect';
import { eq, sql } from 'drizzle-orm';
import { type AttachmentRoot, openAttachmentRoot } from '../src/attachments/attachment-root.ts';
import { createIssue } from '../src/issues/issue-create.ts';
import { readIssue } from '../src/issues/issue-read.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentsTable } from '../src/postgres/schema.ts';
import { insertProject } from '../src/projects/insert-project.ts';
import { ProjectHasAgentsError } from '../src/projects/project-errors.ts';
import { archiveProject, deleteProject } from '../src/projects/project-lifecycle.ts';
import { offlineDelivery } from './agent-inbox-harness.ts';
import {
    assignNewIssue,
    insertCrewTask,
    insertTaskPlace,
    seedTaskBoard,
    type TaskBoard,
} from './issue-delivery.fixture.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';

const runtime = makeTestRuntime();
let cluster: TestDatabase;
let connection: HausConnection;
let rootPath: string;
let root: AttachmentRoot;
let board: TaskBoard;

beforeAll(async () => {
    cluster = await startMigratedDatabase();
    connection = await connectHausDatabase(cluster.databaseUrl);
    rootPath = await mkdtemp(join(tmpdir(), 'haus-project-deletion-'));
    root = await openAttachmentRoot(rootPath, runtime);
});

beforeEach(async () => {
    board = await seedTaskBoard(connection.db);
});

afterAll(async () => {
    await connection?.close();
    await cluster?.stop();
    await runtime.dispose();
    await rm(rootPath, { force: true, recursive: true });
});

test('deleting a Project removes its Tasks and their chats, and leaves the channel they came from', async () => {
    const taskId = await insertTaskPlace(connection.db, board, 'Goes with the Project');
    const crew = await insertCrewTask(connection.db, board, 'Crew goes too');
    await assignNewIssue(connection.db, board, 'Issue goes too');
    const before = await countRows();
    expect(before).toEqual({ channels: 1, issues: 1, messages: 1, tasks: 2, task_chats: 2 });

    await remove();

    expect(await countRows()).toEqual({
        channels: 1,
        issues: 0,
        messages: 1,
        tasks: 0,
        task_chats: 0,
    });
    expect(
        await connection.db.execute(sql`
            select id from projects where id = ${board.projectId}
            union all select id from tasks where id = ${taskId}
        `)
    ).toHaveLength(0);
    const [agent] = await connection.db
        .select({ retiredAt: agentsTable.retiredAt })
        .from(agentsTable)
        .where(eq(agentsTable.id, crew.agentId));
    expect(agent?.retiredAt).toBeInstanceOf(Date);
});

test('an Issue its Task filed in another Project outlives the deleted Project', async () => {
    const { db } = connection;
    const { serverId } = board.seed;
    const otherProjectId = createOpaqueId('prj');
    await insertProject(db, { id: otherProjectId, name: 'other', serverId });
    const crew = await insertCrewTask(db, board, 'Finds work for another Project');
    const { issue } = await createIssue(
        db,
        { kind: 'task', taskId: crew.taskId },
        { projectId: otherProjectId, serverId, title: 'Outlives its filer' }
    );

    await remove();

    expect(await countRows()).toMatchObject({ tasks: 0, task_chats: 0 });
    expect(await readIssue(db, serverId, issue.id)).toMatchObject({
        creator: { agentId: board.seed.agentId, kind: 'captain' },
        title: 'Outlives its filer',
    });
});

test('a Captain’s home blocks archive and delete, and a retired Captain’s home is cleared', async () => {
    const { agentId, serverId } = board.seed;
    const home = eq(agentsTable.id, agentId);
    await connection.db.update(agentsTable).set({ homeProjectId: board.projectId }).where(home);
    await expect(
        archiveProject(connection.db, owner(), { projectId: board.projectId, serverId })
    ).rejects.toBeInstanceOf(ProjectHasAgentsError);
    await expect(remove()).rejects.toBeInstanceOf(ProjectHasAgentsError);

    await connection.db.update(agentsTable).set({ retiredAt: new Date() }).where(home);
    await remove();
    expect(
        await connection.db
            .select({ homeProjectId: agentsTable.homeProjectId })
            .from(agentsTable)
            .where(home)
    ).toEqual([{ homeProjectId: null }]);
});

const owner = () => ({ id: board.seed.userId });

const remove = () =>
    deleteProject(
        connection.db,
        root,
        owner(),
        { confirmation: 'board', projectId: board.projectId, serverId: board.seed.serverId },
        offlineDelivery(connection.db, board.seed).delivery
    );

async function countRows() {
    const { serverId } = board.seed;
    const [row] = await connection.db.execute(sql`
        select
            (select count(*)::int from chats where server_id = ${serverId} and kind = 'channel')
                as channels,
            (select count(*)::int from chats where server_id = ${serverId} and kind = 'task')
                as task_chats,
            (select count(*)::int from chat_messages where server_id = ${serverId}) as messages,
            (select count(*)::int from tasks where server_id = ${serverId}) as tasks,
            (select count(*)::int from issues where server_id = ${serverId}) as issues
    `);
    return row;
}
