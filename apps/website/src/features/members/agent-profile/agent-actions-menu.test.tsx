import { expect, test } from 'bun:test';
import { Dropdown } from '@heroui/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AgentActionsSections } from './agent-actions-menu.tsx';

test('the profile menu lists session actions first and keeps permissions in All settings', () => {
    const markup = renderToStaticMarkup(
        <Dropdown.Menu aria-label="Captain actions">
            <AgentActionsSections disabledKeys={new Set(['stop'])} run={() => undefined} />
        </Dropdown.Menu>
    );
    expect(markup).toContain('Stop');
    expect(markup).toContain('Delete Captain');
    expect(markup).not.toContain('Profile');
    expect(markup.indexOf('Stop')).toBeLessThan(markup.indexOf('Delete Captain'));
    expect(markup).not.toContain('Permissions');
});
