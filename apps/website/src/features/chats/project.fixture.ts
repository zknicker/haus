import type { Project } from '@haus/api';

export function testProject(overrides: Partial<Project> = {}) {
    return {
        archivedAt: null,
        color: null,
        defaultMachine: null,
        description: null,
        homeAgentIds: [],
        icon: null,
        id: 'prj_ops',
        key: 'OPS',
        keyEditable: true,
        name: 'ops',
        serverId: 'server_one',
        taskKeyId: 'key_ops',
        ...overrides,
    } satisfies Project;
}
