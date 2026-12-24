import { expect, test } from 'bun:test';
import { homeSendErrorMessage, homeSendFailedMessage, planHomeTask } from './home-send.ts';

const ask = {
    attachments: [],
    captainId: null,
    computerId: 'cmp_mini',
    model: 'claude-opus-5-5',
    projectChatId: 'cht_eng',
    reasoningEffort: null,
    repo: null,
    requestId: 'req_1',
    serverId: 'srv_haus',
};

test('a Home ask carries its repo, base branch and reasoning effort', () => {
    expect(
        planHomeTask(
            {
                ...ask,
                reasoningEffort: 'high',
                repo: { name: 'haus/web', ref: 'release/31' },
                text: 'Fix it',
            },
            []
        )
    ).toMatchObject({ reasoningEffort: 'high', ref: 'release/31', repo: 'haus/web' });
    const onDefault = planHomeTask(
        { ...ask, repo: { name: 'haus/web', ref: null }, text: 'Go' },
        []
    );
    expect(onDefault).toMatchObject({ repo: 'haus/web' });
    expect(onDefault).not.toHaveProperty('ref');
    expect(onDefault).not.toHaveProperty('reasoningEffort');
});

test('a Home ask starts a Task in its Project with the prompt as its first message', () => {
    expect(
        planHomeTask({ ...ask, text: ' Fix composer fonts \nThey fall back to Arial. ' }, [])
    ).toEqual({
        computerId: 'cmp_mini',
        model: 'claude-opus-5-5',
        projectId: 'cht_eng',
        prompt: 'Fix composer fonts \nThey fall back to Arial.',
        requestId: 'req_1',
        serverId: 'srv_haus',
    });
});

test('a Home ask for a Captain names that Captain', () => {
    expect(planHomeTask({ ...ask, captainId: 'agt_forge', text: 'Ship it' }, [])).toMatchObject({
        captainId: 'agt_forge',
    });
    expect(planHomeTask({ ...ask, text: 'Ship it' }, [])).not.toHaveProperty('captainId');
});

test('with no Machine picked the Project default applies', () => {
    expect(planHomeTask({ ...ask, computerId: null, text: 'Ship it' }, [])).not.toHaveProperty(
        'computerId'
    );
});

test('a Home ask with only an image carries it and an empty prompt', () => {
    expect(planHomeTask({ ...ask, text: ' \n ' }, ['att_mock'])).toMatchObject({
        attachmentIds: ['att_mock'],
        prompt: '',
    });
});

test('a failed start shows a Server refusal as written and anything else as one short line', () => {
    expect(
        homeSendErrorMessage({
            data: { code: 'CONFLICT' },
            message: 'This Project is archived.',
        })
    ).toBe('This Project is archived.');
    expect(
        homeSendErrorMessage({
            data: { code: 'INTERNAL_SERVER_ERROR' },
            message: 'Failed query: insert into "agents" values ($1) params: agt_1',
        })
    ).toBe(homeSendFailedMessage);
    expect(homeSendErrorMessage({ data: null, message: 'Failed to fetch' })).toBe(
        homeSendFailedMessage
    );
});
