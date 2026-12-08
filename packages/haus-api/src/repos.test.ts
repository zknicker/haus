import { expect, test } from 'bun:test';
import { invocationOperationSchema, invokeResultSchema } from './agent-invocations.ts';
import { repoFolderAnswerSchema, repoFolderRequestSchema } from './repo-folder-requests.ts';
import {
    agentRepoBranch,
    repoFolderSchema,
    repoNameSchema,
    taskRepoBranch,
    taskRepoBranchPrefix,
} from './repos.ts';

test('a repo is a lower-cased owner/name, .github included, and never a . or .. segment', () => {
    expect(repoNameSchema.parse(' ZKnicker/Grotto ')).toBe('zknicker/grotto');
    expect(repoNameSchema.parse('acme/.github')).toBe('acme/.github');
    expect(repoNameSchema.safeParse('grotto').success).toBe(false);
    expect(repoNameSchema.safeParse('../hooks').success).toBe(false);
    expect(repoNameSchema.safeParse('acme/.').success).toBe(false);
    expect(repoNameSchema.safeParse('owner/name/extra').success).toBe(false);
});

test('a Captain branch is haus/<agent-id>/<name>', () => {
    expect(agentRepoBranch('agt_1234567890abcdef', 'zknicker/grotto')).toBe(
        'haus/agt_1234567890abcdef/grotto'
    );
});

test('a Task branch is haus/<short-id>-<slug>, the slug a short kebab form of its title', () => {
    expect(taskRepoBranch('k3mq7xta', 'Fix the login flow!')).toBe(
        'haus/k3mq7xta-fix-the-login-flow'
    );
    expect(taskRepoBranch('k3mq7xta', '  Café: naïve   résumé  ')).toBe(
        'haus/k3mq7xta-cafe-naive-resume'
    );
    expect(
        taskRepoBranch('k3mq7xta', 'Rework the whole onboarding flow for new teams and their bots')
    ).toBe('haus/k3mq7xta-rework-the-whole-onboarding-flow-for-new');
    expect(taskRepoBranch('k3mq7xta', '🚀🚀')).toBe('haus/k3mq7xta-task');
    expect(taskRepoBranch('k3mq7xta', 'x').startsWith(taskRepoBranchPrefix('k3mq7xta'))).toBe(true);
});

test("a checkout's session is a Captain, or a Task with its short id and title", () => {
    const operation = { kind: 'repo-checkout', ref: null, repository: 'acme/app' } as const;
    for (const session of [
        { kind: 'captain' },
        { kind: 'task', shortId: 'k3mq7xta', title: 'Fix login' },
    ]) {
        expect(invocationOperationSchema.safeParse({ ...operation, session }).success).toBe(true);
    }
    for (const session of [
        { kind: 'task', shortId: 'K3MQ', title: 'Fix login' },
        { kind: 'task', shortId: 'k3mq7xta', title: '' },
        { kind: 'captain', shortId: 'k3mq7xta' },
    ]) {
        expect(invocationOperationSchema.safeParse({ ...operation, session }).success).toBe(false);
    }
});

test('a linked folder names who linked it and a Haus clone names nobody', () => {
    const base = {
        addedAt: '2026-11-30T12:00:00.000Z',
        computerId: 'cmp_1',
        path: '/Users/ada/src/widgets',
        repository: 'acme/widgets',
    };
    const addedBy = { name: 'Ada', userId: 'usr_1' };
    expect(repoFolderSchema.parse({ ...base, addedBy, kind: 'linked' }).kind).toBe('linked');
    expect(repoFolderSchema.parse({ ...base, kind: 'haus-clone' }).kind).toBe('haus-clone');
    expect(repoFolderSchema.safeParse({ ...base, kind: 'linked' }).success).toBe(false);
    expect(repoFolderSchema.safeParse({ ...base, addedBy, kind: 'haus-clone' }).success).toBe(
        false
    );
});

test('a checkout names its repo and ref, and only the Server sets its source', () => {
    const operation = { kind: 'repo-checkout', ref: null, repository: 'ZKnicker/Grotto' } as const;
    expect(invocationOperationSchema.parse(operation)).toEqual({
        ...operation,
        repository: 'zknicker/grotto',
    });
    for (const source of [
        { kind: 'folder', path: '/Users/zach/grotto' },
        { kind: 'clone', reposFolder: null },
        { kind: 'clone', reposFolder: '/Volumes/code/repos' },
    ]) {
        expect(invocationOperationSchema.safeParse({ ...operation, source }).success).toBe(true);
    }
    for (const source of [
        { kind: 'folder', path: 'relative' },
        { kind: 'clone' },
        { kind: 'clone', path: '/Users/zach/grotto', reposFolder: null },
    ]) {
        expect(invocationOperationSchema.safeParse({ ...operation, source }).success).toBe(false);
    }
    expect(
        invocationOperationSchema.safeParse({ ...operation, folder: '/Users/zach/grotto' }).success
    ).toBe(false);
});

test('a checkout result reports the clone it made or reused', () => {
    const result = {
        invocationId: 'inv_1',
        outcome: 'completed',
        output: { kind: 'text', text: 'Worktree ready.' },
        repoClone: { path: '/Users/zach/.haus/repos/acme/widgets', repository: 'Acme/Widgets' },
        truncated: false,
        type: 'invoke-result',
    } as const;
    expect(invokeResultSchema.parse(result).repoClone?.repository).toBe('acme/widgets');
    expect(
        invokeResultSchema.safeParse({ ...result, repoClone: { path: 'acme/widgets' } }).success
    ).toBe(false);
});

test('folder requests take an absolute path, and a Repos folder may be the default', () => {
    const request = (operation: object) => ({
        operation,
        requestId: 'req_1',
        type: 'repo-folder-request',
    });
    for (const operation of [
        { kind: 'inspect', path: '/Users/zach/Programming/grotto' },
        { kind: 'scan', path: '/Users/zach/Programming' },
        { kind: 'prepare-repos-folder', path: null },
        { kind: 'prepare-repos-folder', path: '/Volumes/code/repos' },
    ]) {
        expect(repoFolderRequestSchema.safeParse(request(operation)).success).toBe(true);
    }
    for (const operation of [
        { kind: 'inspect', path: 'grotto' },
        { kind: 'scan', path: 'Programming' },
        { kind: 'prepare-repos-folder' },
    ]) {
        expect(repoFolderRequestSchema.safeParse(request(operation)).success).toBe(false);
    }
});

test('a scan answers the real path and the GitHub checkouts it found', () => {
    const answer = {
        checkouts: [{ path: '/Users/zach/Programming/grotto', repository: 'ZKnicker/Grotto' }],
        kind: 'scan',
        path: '/Users/zach/Programming',
    } as const;
    expect(repoFolderAnswerSchema.parse(answer)).toEqual({
        ...answer,
        checkouts: [{ path: '/Users/zach/Programming/grotto', repository: 'zknicker/grotto' }],
    });
    expect(
        repoFolderAnswerSchema.safeParse({
            isDefault: true,
            kind: 'prepare-repos-folder',
            path: '/Users/zach/.haus/computer/servers/srv_1/repos',
        }).success
    ).toBe(true);
    expect(
        repoFolderAnswerSchema.safeParse({ kind: 'prepare-repos-folder', path: null }).success
    ).toBe(false);
});
