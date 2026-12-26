import { createHash } from 'node:crypto';
import type { SQL } from 'bun';
import { and, eq } from 'drizzle-orm';
import type { HausDatabase } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { projectsTable } from '../src/postgres/schema.ts';
import { insertProject } from '../src/projects/insert-project.ts';

const homeProjectName = 'general';

export async function testAgentHome(db: HausDatabase, serverId: string) {
    const [general] = await db
        .select({ id: projectsTable.id })
        .from(projectsTable)
        .where(and(eq(projectsTable.serverId, serverId), eq(projectsTable.name, homeProjectName)))
        .limit(1);
    if (general) {
        return general.id;
    }
    const id = createOpaqueId('prj');
    await insertProject(db, { id, name: homeProjectName, serverId });
    return id;
}

export async function testSqlAgentHome(sql: SQL, serverId: string) {
    const digest = createHash('sha256').update(serverId).digest('hex').slice(0, 16);
    await sql`
        insert into task_keys (id, server_id, key) values (${`tky_${digest}`}, ${serverId}, 'GEN')
        on conflict do nothing
    `;
    await sql`
        insert into projects (id, server_id, name, task_key_id)
        select ${`prj_${digest}`}, ${serverId}, ${homeProjectName}, id
        from task_keys where server_id = ${serverId} and key = 'GEN'
        on conflict do nothing
    `;
    const [general] = (await sql`
        select id from projects where server_id = ${serverId} and name = ${homeProjectName}
    `) as { id: string }[];
    if (!general) {
        throw new Error(`Server ${serverId} has no ${homeProjectName} Project.`);
    }
    return general.id;
}
