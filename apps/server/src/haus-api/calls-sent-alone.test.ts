import { expect, test } from 'bun:test';
import { callsSentAlone } from '@haus/api';
import { hausRouter } from './router.ts';

interface Procedure {
    _def: { resolver: (...input: never[]) => unknown; type: string };
}

const procedures = Object.entries(
    hausRouter._def.procedures as unknown as Record<string, Procedure>
);

const answersFromMemory = new Set([
    'agent.machine',
    'computer.list',
    'devServer.list',
    'taskCheckout.list',
]);

const outside =
    /\b(computerConnections|githubApp|mcpIconResolver|mcpOAuthRelay|mcpRuntime|runnerLink)\b|\(ctx,/;

test('every read that can wait on a Mac, GitHub or another service is sent alone', () => {
    const waiting = procedures
        .filter(([, { _def }]) => _def.type === 'query' && outside.test(_def.resolver.toString()))
        .map(([path]) => path);

    expect(waiting).toContain('repo.access');
    expect(waiting).toContain('browser.get');
    expect(
        waiting.filter((path) => !(callsSentAlone.has(path) || answersFromMemory.has(path)))
    ).toEqual([]);
});

test('every call sent alone exists on the Server', () => {
    const paths = new Set(procedures.map(([path]) => path));
    expect([...callsSentAlone].filter((path) => !paths.has(path))).toEqual([]);
});
