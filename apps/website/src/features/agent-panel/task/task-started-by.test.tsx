import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { originAuthor, originPlace } from '../../tasks/origin/task-origin-model.ts';
import { TaskFactList } from './task-facts.tsx';

const agents = [{ avatarUrl: null, displayName: 'Blippy', id: 'agent_1' }];
const humans = {
    avatarUrl: () => null,
    member: () => ({
        avatarUrl: null,
        description: null,
        displayName: 'Zach',
        email: null,
        handle: 'zach',
        joinedAt: '2026-01-01T00:00:00.000Z',
        role: 'owner' as const,
        timezone: null,
        userId: 'user_1',
    }),
    name: () => 'Zach',
};

test('a Task with an origin is started by its message author in its place, with a chevron', () => {
    const markup = renderToStaticMarkup(
        <TaskFactList
            startedBy={{
                open: () => {},
                person: originAuthor({ kind: 'human', userId: 'user_1' }, agents, humans),
                place: originPlace({ kind: 'channel', name: 'product', peerAgentId: null }, agents),
            }}
        />
    );
    expect(markup).toContain('Started by');
    expect(markup).toContain('Zach');
    expect(markup).toContain(' · #product');
    expect(markup).toContain('list-view__item-action');
});

test('a Task with no origin names only its creator and opens nothing', () => {
    const markup = renderToStaticMarkup(
        <TaskFactList
            startedBy={{ open: null, person: { avatarUrl: null, name: 'Blippy' }, place: null }}
        />
    );
    expect(markup).toContain('Started by');
    expect(markup).toContain('Blippy');
    expect(markup).not.toContain(' · ');
    expect(markup).not.toContain('list-view__item-action');
});
