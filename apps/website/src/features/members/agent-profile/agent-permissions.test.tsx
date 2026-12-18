import { afterAll, expect, mock, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { testAgent } from '../agent.fixture.ts';

const actualAdmin = { ...(await import('../../../hooks/members/use-agent-connection-admin.ts')) };

mock.module('../../../hooks/members/use-agent-connection-admin.ts', () => ({
    useAgentConnectionAdmin: () => ({ isPending: false, setConnectionAdmin: () => undefined }),
}));

const actualPickup = { ...(await import('../../../hooks/members/use-agent-proactive-work.ts')) };

mock.module('../../../hooks/members/use-agent-proactive-work.ts', () => ({
    useAgentProactiveWork: () => ({ isPending: false, setProactiveWork: () => undefined }),
}));

const { AgentPermissions } = await import('./agent-permissions.tsx');
mock.restore();

afterAll(() => {
    mock.module('../../../hooks/members/use-agent-connection-admin.ts', () => actualAdmin);
    mock.module('../../../hooks/members/use-agent-proactive-work.ts', () => actualPickup);
});

function render(canManage: boolean, connectionAdmin = false, proactiveWork = true) {
    return renderToStaticMarkup(
        <AgentPermissions
            agent={testAgent({ connectionAdmin, proactiveWork })}
            canManage={canManage}
            serverId="srv_one"
        />
    );
}

test('an Owner or Admin sees the Permissions list with the Manage connections row', () => {
    const markup = render(true);
    expect(markup).toContain('Permissions');
    expect(markup).toContain('Manage connections');
    expect(markup).toContain('Can add connections to any Project and remove them');
    expect(markup).toContain('aria-label="Let Fen manage connections"');
});

test('the Permissions section carries no section description', () => {
    expect(render(true)).not.toContain('Choose what this Agent can manage for other Agents.');
});

test('the switch reflects the Agent record', () => {
    const off = render(true, false, false);
    const on = render(true, true, false);
    expect(on).not.toEqual(off);
    expect(on).toMatch(/data-selected="true"/u);
    expect(off).not.toMatch(/data-selected="true"/u);
});

test('a Member sees no Permissions section at all', () => {
    expect(render(false)).toBe('');
});

test('proactive work can be paused independently', () => {
    expect(render(true)).toContain('Proactive work for Fen');
    expect(render(true)).toMatch(/data-selected="true"/u);
    expect(render(true, false, false)).not.toMatch(/data-selected="true"/u);
});
