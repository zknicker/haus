import { expect, test } from 'bun:test';
import { taskStartInputSchema } from './task-input.ts';

const start = {
    model: 'claude-opus-5-5',
    projectId: 'cht_project',
    prompt: 'Fix the export',
    requestId: 'req-1',
    serverId: 'srv_one',
};

test('a person start takes a repo, a base ref and a reasoning effort', () => {
    expect(
        taskStartInputSchema.parse({
            ...start,
            reasoningEffort: 'high',
            ref: 'release/31',
            repo: 'Haus/Web',
        })
    ).toMatchObject({ reasoningEffort: 'high', ref: 'release/31', repo: 'haus/web' });
});

test('a person start names a Captain or none', () => {
    expect(taskStartInputSchema.parse({ ...start, captainId: 'agt_orbit' }).captainId).toBe(
        'agt_orbit'
    );
    expect(taskStartInputSchema.parse(start).captainId).toBeUndefined();
});

test('a person start takes attachments, with or without a prompt, and never nothing', () => {
    const attached = { ...start, attachmentIds: ['att_one', 'att_two'] };
    expect(taskStartInputSchema.parse(attached).attachmentIds).toEqual(['att_one', 'att_two']);
    expect(taskStartInputSchema.safeParse({ ...attached, prompt: '  ' }).success).toBe(true);
    expect(taskStartInputSchema.safeParse({ ...start, prompt: '  ' }).success).toBe(false);
    expect(
        taskStartInputSchema.safeParse({ ...start, attachmentIds: ['att_one', 'att_one'] }).success
    ).toBe(false);
});

test('a person start refuses a ref without a repo, a ref range, and the default effort', () => {
    expect(taskStartInputSchema.safeParse({ ...start, ref: 'main' }).success).toBe(false);
    expect(
        taskStartInputSchema.safeParse({ ...start, ref: 'main~2', repo: 'haus/web' }).success
    ).toBe(false);
    expect(
        taskStartInputSchema.safeParse({ ...start, ref: 'my branch', repo: 'haus/web' }).success
    ).toBe(false);
    expect(taskStartInputSchema.safeParse({ ...start, reasoningEffort: 'default' }).success).toBe(
        false
    );
});
