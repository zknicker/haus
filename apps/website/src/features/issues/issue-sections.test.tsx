import { expect, test } from 'bun:test';
import type { IssuePullRequest } from '@haus/api';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { IssuePullRequests } from './issue-sections.tsx';

test('a pull request two tasks share is listed once', () => {
    const markup = renderToStaticMarkup(
        <MemoryRouter>
            <Routes>
                <Route element={<Outlet context={{ server: { slug: 'dev' } }} />}>
                    <Route
                        element={
                            <IssuePullRequests
                                pullRequests={[
                                    openedBy('tsk_1', 512),
                                    openedBy('tsk_2', 512),
                                    openedBy('tsk_2', 513),
                                ]}
                            />
                        }
                        path="/"
                    />
                </Route>
            </Routes>
        </MemoryRouter>
    );
    const titles = markup.match(/haus\/app#\d+(?=<)/gu);
    expect(titles).toEqual(['haus/app#512', 'haus/app#513']);
});

function openedBy(taskId: string, number: number) {
    return { number, repository: 'haus/app', state: 'open', taskId } satisfies IssuePullRequest;
}
