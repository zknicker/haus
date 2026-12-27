import { describe, expect, test } from 'bun:test';
import { TRPCClientError } from '@trpc/client';
import { testProject } from '../features/chats/project.fixture.ts';
import { testAgent } from '../features/members/agent.fixture.ts';
import {
    activeProjects,
    agentHomeProject,
    matchesProjectSearch,
    projectCaptains,
    projectRefusalCode,
} from './project-homes.ts';

const haus = testProject({
    homeAgentIds: ['agt_blippy', 'agt_cove'],
    id: 'prj_haus',
    name: 'haus',
});
const ops = testProject({ homeAgentIds: ['agt_tiny', 'agt_nova'], id: 'prj_ops', name: 'ops' });
const empty = testProject({ id: 'prj_new', name: 'new' });
const projects = [haus, ops, empty];
const blippy = testAgent({ handle: 'blippy', id: 'agt_blippy' });
const cove = testAgent({ handle: 'cove', id: 'agt_cove' });
const tiny = testAgent({ handle: 'tiny', id: 'agt_tiny' });
const nova = testAgent({ handle: 'nova', id: 'agt_nova' });
const retired = testAgent({ handle: 'gone', id: 'agt_gone' });
const agents = [blippy, cove, tiny, nova, retired];

describe('Project homes', () => {
    test('an Agent lives in the Project that lists it', () => {
        expect(agentHomeProject(projects, 'agt_tiny')?.name).toBe('ops');
        expect(agentHomeProject(projects, 'agt_gone')).toBeUndefined();
    });

    test('a picker offers Projects in Server order, never an archived one', () => {
        const archived = testProject({ archivedAt: '2026-11-01T00:00:00.000Z', id: 'prj_old' });
        const everything = [...projects, archived];

        expect(activeProjects(everything)).toEqual(projects);
        expect(activeProjects(everything, 'prj_ops')).toEqual([haus, empty]);
    });

    test('Project search matches any part of the name, ignoring case', () => {
        expect(matchesProjectSearch('onboarding-owner', ' OWN')).toBe(true);
        expect(matchesProjectSearch('ops', 'product')).toBe(false);
        expect(matchesProjectSearch('ops', '')).toBe(true);
    });

    test("a Project's Captains keep its order and every other homed Agent can move in", () => {
        const { candidates, captains } = projectCaptains(projects, agents, 'prj_ops');
        expect(captains.map((agent) => agent.handle)).toEqual(['tiny', 'nova']);
        expect(candidates.map(({ agent, home }) => `${agent.handle}@${home.name}`)).toEqual([
            'blippy@haus',
            'cove@haus',
        ]);
    });

    test('a new Project has no Captains and everyone homed is a candidate', () => {
        const { candidates, captains } = projectCaptains(projects, agents, 'prj_new');
        expect(captains).toEqual([]);
        expect(candidates.map(({ agent }) => agent.handle)).toEqual([
            'blippy',
            'cove',
            'tiny',
            'nova',
        ]);
    });

    test('a refusal reads its Project code from the Server error data', () => {
        const refused = TRPCClientError.from({
            error: {
                code: -32_009,
                data: { code: 'CONFLICT', project: { code: 'PROJECT_HAS_AGENTS' } },
                message:
                    'Captains live in this Project: @tiny. Move them to another Project first.',
            },
        });
        expect(projectRefusalCode(refused)).toBe('PROJECT_HAS_AGENTS');
        expect(projectRefusalCode(new Error('offline'))).toBeNull();
        expect(projectRefusalCode(null)).toBeNull();
    });
});
