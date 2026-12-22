import { expect, test } from 'bun:test';
import { drivePushFixture, expectOutcome } from './drive-push.fixture.ts';

const drive = drivePushFixture();
const folder = 'agents/orbit/skills/release-checks';
const push = { push_id: 'run_skill_authoring' };

test('a skill an Agent writes, edits and removes in its Drive folder is what the skill reads return', async () => {
    const run = await drive.dispatch(push.push_id);
    const read = async (suffix = '') => {
        const response = await fetch(
            new URL(`/api/agent/skills${suffix}`, drive.fixture.harness.url),
            { headers: { authorization: `Bearer ${run.token}` } }
        );
        return { body: await response.json(), status: response.status };
    };
    const created = expectOutcome(
        await drive.putOutcome(
            run,
            { ...push, path: `${folder}/SKILL.md`, request_id: 'skill-create' },
            '---\nname: release-checks\ndescription: Verify a release.\n---\nRun the checks.\n'
        ),
        'committed'
    );
    expectOutcome(
        await drive.putOutcome(
            run,
            { ...push, path: `${folder}/references/checklist.md`, request_id: 'skill-support' },
            '- Tag\n'
        ),
        'committed'
    );
    expect((await read()).body).toMatchObject({
        skills: [{ description: 'Verify a release.', id: 'release-checks' }],
    });
    expect((await read('/release-checks')).body).toMatchObject({
        content: expect.stringContaining('Run the checks.'),
        supportFiles: [{ path: 'references/checklist.md' }],
    });

    const edited = expectOutcome(
        await drive.putOutcome(
            run,
            {
                ...push,
                base_revision_id: created.current.revision_id,
                path: `${folder}/SKILL.md`,
                request_id: 'skill-edit',
            },
            '---\nname: release-checks\ndescription: Verify a tagged release.\n---\nRun them all.\n'
        ),
        'committed'
    );
    expect((await read('/release-checks')).body).toMatchObject({
        content: expect.stringContaining('Run them all.'),
        description: 'Verify a tagged release.',
    });

    await drive.deleteOutcome(run, {
        ...push,
        base_revision_id: edited.current.revision_id,
        path: `${folder}/SKILL.md`,
        request_id: 'skill-delete',
    });
    expect((await read('/release-checks')).status).toBe(404);
    expect((await read()).body).toEqual({ skills: [] });
});
