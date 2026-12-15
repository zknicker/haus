import { expect, test } from 'bun:test';
import { defaultVisualsSkill } from '@haus/agent-workspace';
import { drivePushFixture } from './drive-push.fixture.ts';

const drive = drivePushFixture({ seedManagedSkills: true });

test('skill reads return the Agent’s Drive instructions and support file hashes as JSON', async () => {
    const runner = await drive.orbitWriter();
    const get = (suffix: string) =>
        fetch(new URL('/api/agent/skills' + suffix, drive.fixture.harness.url), {
            headers: { authorization: 'Bearer ' + runner.token },
        });
    const instructions = '---\ndescription: Track issues\n---\n# Issue tracker';
    await drive.publish(
        runner,
        { path: 'agents/orbit/skills/issue-tracker/SKILL.md' },
        instructions
    );
    const list = await get('');
    expect(list.status).toBe(200);
    expect(await list.json()).toMatchObject({
        skills: expect.arrayContaining([
            expect.objectContaining({ id: 'visuals', description: expect.any(String) }),
            expect.objectContaining({ id: 'issue-tracker', description: 'Track issues' }),
        ]),
    });
    expect(await (await get('/issue-tracker')).json()).toMatchObject({
        content: instructions,
        supportFiles: [],
    });
    const peer = await drive.peerWriter();
    const other = await fetch(
        new URL('/api/agent/skills/issue-tracker', drive.fixture.harness.url),
        { headers: { authorization: 'Bearer ' + peer.token } }
    );
    expect(other.status).toBe(404);
    const view = await get('/visuals');
    expect(await view.json()).toMatchObject({
        id: 'visuals',
        content: defaultVisualsSkill,
        hash: expect.stringMatching(/^[a-f0-9]{64}$/u),
        supportFiles: expect.arrayContaining([
            expect.objectContaining({ path: expect.any(String), hash: expect.any(String) }),
        ]),
    });
    expect((await get('/missing')).status).toBe(404);
    expect((await get('/..%2Fpeer')).status).toBe(400);
    expect((await fetch(new URL('/api/agent/skills', drive.fixture.harness.url))).status).toBe(401);
});
