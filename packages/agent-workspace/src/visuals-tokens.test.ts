import { expect, test } from 'bun:test';
import { agentHtmlTokenNames } from '../../../apps/website/src/agent-html/tokens.ts';
import {
    fragmentFiles,
    skillModules,
} from '../../../scripts/visuals-lab/engine/skill-fragments.mjs';
import { defaultVisualsSkill, visualsSkillFiles } from './managed-skills.ts';

const moduleSource = (name: string) => visualsSkillFiles[`references/${name}`] ?? '';
const everySkillSource = () => [
    defaultVisualsSkill,
    ...skillModules.map(moduleSource),
    ...fragmentFiles().map((file: string) => moduleSource(`fragments/${file}`)),
];

const retiredTokens = [
    '--brand',
    '--info',
    '--primary',
    '--secondary',
    '--card',
    '--popover',
    '--subtle',
    '--destructive',
    '--input',
    '--ring',
    '--foreground-quaternary',
    '--font-heading',
    '--app-code-font-size',
    '--t-micro',
    '--t-fast',
    '--t-normal',
    '--t-slow',
    '--ease-out',
    '--ease-in',
    '--ease-standard',
    '--radius-sm',
    '--radius-md',
    '--radius-lg',
    '--radius-xl',
    '--radius-2xl',
    '--label-blue-fg',
    '--label-gray-fg',
    '--surface-shadow',
    '--overlay-shadow',
    '--ease-in-out-quad',
    '--surface-2',
    '--surface-3',
    '--surface-4',
];

test('the skill teaches every name the frame publishes', () => {
    const everything = everySkillSource().join('\n');
    expect(
        [...agentHtmlTokenNames, '--chart-grid', '--chart-label'].filter(
            (token) => !everything.includes(token)
        )
    ).toEqual([]);
});

test('no visuals skill file teaches a retired token name', () => {
    const everything = everySkillSource().join('\n');
    expect(retiredTokens.filter((token) => everything.includes(token))).toEqual([]);
});
