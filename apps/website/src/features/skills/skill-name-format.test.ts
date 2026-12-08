import { expect, test } from 'bun:test';
import { formatSkillName } from './skill-name-format.ts';

test('formats skill names into readable titles', () => {
    expect(
        [
            'image-gen',
            'skill_creator',
            'pdf-tools',
            'github-mcp',
            'memory:memory',
            'team:custom-skill',
        ].map(formatSkillName)
    ).toEqual([
        'Image Gen',
        'Skill Creator',
        'PDF Tools',
        'GitHub MCP',
        'Memory',
        'Team:custom Skill',
    ]);
});
