import { expect, test } from 'bun:test';
import {
    fragmentFiles,
    skillModules,
} from '../../../scripts/visuals-lab/engine/skill-fragments.mjs';
import { defaultVisualsSkill, visualsSkillFiles } from './managed-skills.ts';

const moduleSource = (name: string) => visualsSkillFiles[`references/${name}`] ?? '';
const flowText = (text: string) => text.replace(/\s+/gu, ' ');
const everySkillSource = () => [
    defaultVisualsSkill,
    ...skillModules.map(moduleSource),
    ...fragmentFiles().map((file: string) => moduleSource(`fragments/${file}`)),
];

test('visuals retires the 24px bar cap and draws column charts as fluid plots', () => {
    const marks = flowText(moduleSource('marks-and-anatomy.md'));

    for (const source of everySkillSource()) {
        expect(flowText(source)).not.toMatch(/at most 24px/iu);
        expect(source).not.toContain('Math.min(24, slot');
    }
    expect(marks).toContain('**x is a percentage of its width and y is pixels**');
    expect(marks).toContain('the plot `<svg width="100%" height="240">`');
});

test('visuals sizes the tick gutter by the measured glyph widths', () => {
    const marks = flowText(moduleSource('marks-and-anatomy.md'));

    expect(marks).toContain('`%` and `M` count 11.4');
    expect(marks).toContain("'%M'.includes(c) ? 11.4 : 7.6");
    expect(flowText(defaultVisualsSkill)).toContain('11.4 for `%` or `M`, plus 8');
});

test('visuals keeps the reply to the takeaway and reports inline', () => {
    const skill = flowText(defaultVisualsSkill);

    expect(skill).toContain('**The reply adds only what the visual does not show**');
    expect(skill).toContain('under ~80 words');
    expect(skill).toContain('Routing: anything answered in chat is a **visual**');
    expect(skill).toContain('[report](references/fragments/report.md)');
    expect(flowText(moduleSource('charts.md'))).toContain('## Reports');
});

test('visuals guards against near-coincident lines in the chart procedure', () => {
    const skill = flowText(defaultVisualsSkill);

    expect(skill).toContain('**Before drawing a second line**');
    expect(skill).toContain('dashing one does not fix it');
    expect(skill).toContain('("$381 ahead of pace")');
});
