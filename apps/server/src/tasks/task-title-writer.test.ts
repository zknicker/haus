import { expect, test } from 'bun:test';
import { needsTaskName } from './task-name.ts';
import { cleanTitle, createGeminiTaskTitles } from './task-title-writer.ts';
import { autoTaskTitle } from './task-title.ts';

test('a title loses the quotes, breaks and full stop a model adds', () => {
    expect(cleanTitle('"Count merged pull requests."\n')).toBe('Count merged pull requests');
});

test('an empty or overlong answer names nothing', () => {
    expect(cleanTitle('  ')).toBeNull();
    expect(cleanTitle('word '.repeat(40))).toBeNull();
});

function answering(finishReason: string, sent: string[] = []) {
    const server = Bun.serve({
        fetch: async (request) => {
            sent.push(await request.text());
            return Response.json({
                candidates: [{ content: { parts: [{ text: 'Fix the build' }] }, finishReason }],
            });
        },
        port: 0,
    });
    return {
        [Symbol.dispose]: () => server.stop(true),
        write: createGeminiTaskTitles({
            apiKey: 'key',
            fetch: Object.assign((_url: unknown, init?: RequestInit) => fetch(server.url, init), {
                preconnect: fetch.preconnect,
            }),
        }),
    };
}

test('a pasted token never reaches the title model', async () => {
    const sent: string[] = [];
    using model = answering('STOP', sent);
    const token = `ghp_${'a1B2'.repeat(9)}`;
    expect(await model.write(`Clone the repo using ${token} and fix the build`)).toBe(
        'Fix the build'
    );
    expect(sent.join()).toContain('fix the build');
    expect(sent.join()).not.toContain(token);
});

test('an answer the model did not finish names nothing', async () => {
    using model = answering('MAX_TOKENS');
    expect(await model.write('Fix the build in the long path')).toBeNull();
});

test('only a long request still under its cut title needs a name', () => {
    const prompt = 'Please add a script that counts the merged pull requests in each release';
    const title = autoTaskTitle(prompt);
    expect(needsTaskName({ title, titleCustom: false }, prompt)).toBe(true);
    expect(needsTaskName({ title, titleCustom: true }, prompt)).toBe(false);
    expect(needsTaskName({ title: 'Count merges', titleCustom: false }, prompt)).toBe(false);
    expect(needsTaskName({ title: 'Fix the footer', titleCustom: false }, 'Fix the footer')).toBe(
        false
    );
});
