import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { models } from './models.mjs';

export const variantsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'skills');

export const currentSkill = {
    id: 'current',
    label: 'Current',
    skillDir: null,
    source: 'packages/agent-workspace/src/visuals-skill',
};

const variantName = /^[a-z0-9][a-z0-9.-]*$/u;

export const readSkills = (dir = variantsDir) => [currentSkill, ...readVariants(dir)];

export const readColumns = (lineup = models, dir = variantsDir) => {
    const skills = readSkills(dir);
    return lineup.flatMap((spec) =>
        skills.map((skill) => ({
            ...spec,
            id: columnId(spec.id, skill.id),
            modelId: spec.id,
            skill: skill.id,
            skillDir: skill.skillDir,
        }))
    );
};

export const columnId = (modelId, skillId) =>
    skillId === currentSkill.id ? modelId : `${modelId}@${skillId}`;

export const columnById = (id, columns = readColumns()) =>
    columns.find((column) => column.id === id) ?? null;

export const readVariants = (dir = variantsDir) => {
    if (!existsSync(dir)) {
        return [];
    }
    return readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && variantName.test(entry.name))
        .filter((entry) => entry.name !== currentSkill.id)
        .filter((entry) => existsSync(path.join(dir, entry.name, 'SKILL.md')))
        .map((entry) => ({
            id: entry.name,
            label: entry.name,
            skillDir: path.join(dir, entry.name),
            source: `scripts/visuals-lab/skills/${entry.name}`,
        }))
        .sort((a, b) => a.id.localeCompare(b.id));
};
