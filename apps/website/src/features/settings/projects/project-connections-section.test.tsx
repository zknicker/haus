import { expect, test } from 'bun:test';
import type { McpConnection, Project } from '@haus/api';
import { renderToStaticMarkup } from 'react-dom/server';
import { ProjectConnectionList } from './project-connections-section.tsx';

const project: Project = {
    archived: false,
    chatId: 'cht_design',
    defaultMachine: null,
    homeAgentIds: [],
    isHaus: false,
    key: 'DES',
    keyEditable: true,
    name: 'design',
    serverId: 'srv_one',
    taskKeyId: 'tky_design',
};

function connection(overrides: Partial<McpConnection> = {}) {
    const base: McpConnection = {
        accountLabel: null,
        auth: 'none',
        connected: true,
        grants: [],
        headerNames: [],
        icon: null,
        id: 'mcp_linear0000000000',
        name: 'Linear',
        preset: null,
        serverId: 'srv_one',
        status: 'online',
        summary: null,
        tools: ['list_issues', 'create_issue'],
        url: 'https://mcp.linear.app/mcp',
    };
    return { ...base, ...overrides };
}

function render(connections: McpConnection[], canEdit = true) {
    return renderToStaticMarkup(
        <ProjectConnectionList
            canEdit={canEdit}
            connections={connections}
            isPending={false}
            onChange={() => undefined}
            project={project}
        />
    );
}

test('each connected connection with tools gets a switch for this Project', () => {
    const markup = render([connection()]);
    expect(markup).toContain('Linear');
    expect(markup).toContain('2 tools');
    expect(markup).toContain('aria-label="Use Linear in #design"');
});

test("the switch is on only for this Project's connections", () => {
    const here = { connectionId: 'mcp_linear0000000000', projectId: 'cht_design' };
    const elsewhere = { connectionId: 'mcp_linear0000000000', projectId: 'cht_other' };
    expect(render([connection({ grants: [here] })])).toMatch(/data-selected="true"/u);
    expect(render([connection({ grants: [elsewhere] })])).not.toMatch(/data-selected="true"/u);
});

test('a Member sees the switches but cannot change them', () => {
    expect(render([connection()], false)).toMatch(/data-disabled="true"/u);
    expect(render([connection()], true)).not.toMatch(/data-disabled="true"/u);
});

test('no usable connection shows the quiet empty row', () => {
    expect(render([connection({ connected: false })])).toContain('No connections yet.');
});
