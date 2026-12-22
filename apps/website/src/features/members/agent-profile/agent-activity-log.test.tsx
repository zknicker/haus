import { expect, test } from 'bun:test';
import { MemoryRouter } from 'react-router-dom';
import { renderWithTrpc } from '../../../test-support/trpc-test-provider.tsx';
import { ActivityLog } from './agent-activity-log.tsx';

const agent = { avatarUrl: null, displayName: 'Blippy', id: 'agt_blippy' };
const startedAt = new Date().toISOString();

test('the log waits for the turn it opens, so nothing below that turn moves', () => {
    const markup = renderWithTrpc(
        <MemoryRouter>
            <ActivityLog
                access="journal"
                entries={[
                    {
                        agent,
                        row: {
                            count: 1,
                            latest: {
                                durationMs: 0,
                                endedAt: startedAt,
                                events: [],
                                failureKind: null,
                                kind: 'settled',
                                messageCount: 0,
                                operationCount: 0,
                                operations: [],
                                outputProduced: false,
                                runId: 'run_1',
                                startedAt,
                                status: 'completed',
                                trigger: null,
                            },
                            since: startedAt,
                        },
                        title: { kind: 'none' },
                    },
                ]}
                filter={{ agentIds: [agent.id] }}
                serverId="srv_1"
                serverSlug="dev"
            />
        </MemoryRouter>
    );
    expect(markup).toBe('<div aria-busy="true" class="min-h-0 flex-1"></div>');
});
