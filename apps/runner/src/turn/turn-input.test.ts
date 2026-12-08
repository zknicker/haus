import { expect, test } from 'bun:test';
import {
    composeDriveConflictInput,
    composeInboxDrain,
    composeInboxNotice,
    composeIssueAssignmentInput,
    composeUnknownToolCalls,
} from '@haus/agent-prompt';
import { type AgentStartCommand, agentStartCommandSchema } from '@haus/api';
import { composeTurnInput, type TurnSessionView } from './turn-input.ts';

const chatId = '0196f0c4-7c2e-7a4b-9d3e-2f1a6b8c9d01';

const message = (id: string, sequence: number, content: string) => ({
    chatId,
    content,
    createdAt: `2026-11-19T15:0${sequence}:00.000Z`,
    id,
    senderHandle: 'maya',
    senderType: 'human' as const,
    sequence,
    target: '#product',
});

function start(overrides: Partial<AgentStartCommand>) {
    return agentStartCommandSchema.parse({
        agentId: '0196f0c4-7c2e-7a4b-9d3e-2f1a6b8c9d02',
        agentName: 'blippy',
        chatId,
        inboxDelivery: 'concrete',
        modelId: 'claude-sonnet-5',
        runId: '0196f0c4-7c2e-7a4b-9d3e-2f1a6b8c9d03',
        runtimeId: 'claude-agent-sdk',
        sessionGeneration: 2,
        totalPending: 3,
        type: 'start',
        ...overrides,
    });
}

const first = message('0196f0c4-7c2e-7a4b-9d3e-2f1a6b8c9d11', 1, 'Draft the launch note?');
const second = message('0196f0c4-7c2e-7a4b-9d3e-2f1a6b8c9d12', 2, 'Check the pricing page.');
const third = message('0196f0c4-7c2e-7a4b-9d3e-2f1a6b8c9d13', 3, 'And the changelog.');

const warm: TurnSessionView = {
    isColdStart: false,
    resumesInterruptedTurn: false,
    sessionGeneration: 2,
    sessionKind: 'captain',
};

test('a cold turn drains only the addressed items, a warm one the warm ones too, and the rest is noticed', () => {
    const offered = start({
        drainItemIds: [first.id],
        inbox: [first, second, third],
        warmDrainItemIds: [second.id],
    });
    const cold = composeTurnInput(offered, { ...warm, isColdStart: true }, []);
    const resumed = composeTurnInput(offered, warm, []);

    expect([cold.drained.map((item) => item.id), cold.notice]).toEqual([
        [first.id],
        composeInboxNotice([second, third], 2),
    ]);
    expect([resumed.drained.map((item) => item.id), resumed.notice]).toEqual([
        [first.id, second.id],
        composeInboxNotice([third], 1),
    ]);
    expect(resumed.turnContent).toContain(
        `${composeInboxDrain([first, second], 'captain')}\n\n${resumed.notice}`
    );
});

test('a chatless start carries its own input and drains and notices nothing', () => {
    const driveConflict = {
        files: [
            {
                copyPath: null,
                currentAuthorHandle: 'blippy',
                currentRevisionId: 'rev_1',
                outcome: 'kept_edit' as const,
                path: 'haus/brief.md',
                reason: 'edit_over_delete' as const,
            },
        ],
        id: 'drive-conflict:run_8f2',
        pushId: 'run_8f2',
        writer: { agentId: '0196f0c4-7c2e-7a4b-9d3e-2f1a6b8c9d02', type: 'agent' as const },
    };

    expect(
        composeTurnInput(start({ chatId: null, driveConflict, totalPending: 0 }), warm, [])
    ).toEqual({
        drained: [],
        notice: null,
        turnContent: composeDriveConflictInput(driveConflict, 'blippy'),
    });
});

test('the tool calls a runner crash left unknown lead the next turn', () => {
    const input = composeTurnInput(start({ inbox: [], totalPending: 0 }), warm, ['toolu_1']);

    expect(input.turnContent).toStartWith(`${composeUnknownToolCalls(['toolu_1'])}\n\n`);
});

test('the session kind reaches the drained message and Issue assignment texts', () => {
    const drained = start({ drainItemIds: [first.id], inbox: [first], totalPending: 1 });
    const issueAssignments = [
        {
            by: '@ada',
            byAgent: false,
            code: 'GEN-12',
            id: 'issue-assign:iss_12:2',
            issueId: 'iss_12',
            priority: 'high' as const,
            state: 'todo' as const,
            title: 'Rotate the deploy key',
        },
    ];
    const assigned = start({ chatId: null, issueAssignments, totalPending: 0 });
    const task = { ...warm, sessionKind: 'task' as const };

    expect(composeTurnInput(drained, task, []).turnContent).toContain(
        composeInboxDrain([first], 'task')
    );
    expect(composeTurnInput(assigned, task, []).turnContent).toContain(
        composeIssueAssignmentInput(issueAssignments, 'task')
    );
});
