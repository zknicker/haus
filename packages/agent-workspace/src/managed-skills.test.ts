import { afterEach, beforeEach, expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
    fragmentFiles,
    skillModules,
} from '../../../scripts/visuals-lab/engine/skill-fragments.mjs';
import {
    defaultVisualsSkill,
    seedFactoryManagedSkills,
    visualsSkillFiles,
} from './managed-skills.ts';

const moduleSource = (name: string) => visualsSkillFiles[`references/${name}`] ?? '';

let skillsDir = '';

beforeEach(async () => {
    skillsDir = await mkdtemp(join(tmpdir(), 'haus-managed-skills-'));
});

afterEach(async () => {
    await rm(skillsDir, { force: true, recursive: true });
});

test('restores visuals without removing authored or stale factory skills', async () => {
    await mkdir(join(skillsDir, 'authored'), { recursive: true });
    await writeFile(join(skillsDir, 'authored', 'SKILL.md'), '# Authored\n');
    await mkdir(join(skillsDir, 'haus-agent'), { recursive: true });
    await writeFile(join(skillsDir, 'haus-agent', 'SKILL.md'), '# stale\n');

    await seedFactoryManagedSkills(skillsDir);

    await expect(readFile(join(skillsDir, 'authored', 'SKILL.md'), 'utf8')).resolves.toBe(
        '# Authored\n'
    );
    await expect(readFile(join(skillsDir, 'haus-agent', 'SKILL.md'), 'utf8')).resolves.toBe(
        '# stale\n'
    );
    await expect(readFile(join(skillsDir, 'visuals', 'SKILL.md'), 'utf8')).resolves.toBe(
        defaultVisualsSkill
    );
});

test('every visuals module and fragment seeds into references/ as shipped', async () => {
    await seedFactoryManagedSkills(skillsDir);

    for (const name of skillModules) {
        await expect(
            readFile(join(skillsDir, 'visuals', 'references', name), 'utf8')
        ).resolves.toBe(moduleSource(name));
    }
    for (const file of fragmentFiles()) {
        await expect(
            readFile(join(skillsDir, 'visuals', 'references', 'fragments', file), 'utf8')
        ).resolves.toBe(moduleSource(`fragments/${file}`));
    }
});

test('every fragment is linked from a module index, and every link names a fragment', () => {
    const indexes = skillModules.map(moduleSource).join('\n');
    const links = [...indexes.matchAll(/\(fragments\/([a-z0-9-]+\.md)\)/gu)].map(
        ([, link]) => link
    );

    expect(fragmentFiles().filter((file: string) => !links.includes(file))).toEqual([]);
    expect(links.filter((link) => !fragmentFiles().includes(link))).toEqual([]);
});

test('the core and the skill both route to every module', () => {
    const core = moduleSource('design-system.md');
    const unrouted = skillModules
        .filter((name: string) => name !== 'design-system.md')
        .filter(
            (name: string) =>
                !(core.includes(`(${name})`) && defaultVisualsSkill.includes(`references/${name}`))
        );
    expect(unrouted).toEqual([]);
});
