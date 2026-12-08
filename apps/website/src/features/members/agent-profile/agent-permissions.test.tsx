import { expect, test } from 'bun:test';
import { renderWithTrpc } from '../../../test-support/trpc-test-provider.tsx';
import { testAgent } from '../agent-fixtures.ts';
import { AgentPermissions } from './agent-permissions.tsx';

function render(canManage: boolean, connectionAdmin = false) {
    return renderWithTrpc(
        <AgentPermissions
            agent={testAgent({ connectionAdmin })}
            canManage={canManage}
            serverId="srv_one"
        />
    );
}

test('an Owner or Admin sees a Manage connections switch that reflects the Agent record', () => {
    const off = render(true, false);
    const on = render(true, true);

    expect(off).toContain('Manage connections');
    expect(off).toContain('Can add connections to any Project and remove them');
    expect(off).toContain('aria-label="Let Fen manage connections"');
    expect(off).not.toMatch(/data-selected="true"/u);
    expect(on).toMatch(/data-selected="true"/u);
});

test('a Member sees no Permissions section at all', () => {
    expect(render(false)).toBe('');
});
