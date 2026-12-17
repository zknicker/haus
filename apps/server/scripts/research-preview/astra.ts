import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { z } from 'zod';
import { response, type Research } from './preview.ts';
import prompt from './research.md' with { type: 'text' };
const schema = JSON.stringify(z.toJSONSchema(response));

export function astra(directory: string) {
    const schemaPath = directory + '/response.json';
    writeFileSync(schemaPath, schema, { mode: 0o600 });
    const run: Research = async (packet) => {
        const { PATH, HOME, CODEX_HOME } = process.env;
        const config = ['shell_tool', 'unified_exec', 'apps', 'multi_agent'].flatMap((key) => [
            '-c',
            'features.' + key + '=false',
        ]);
        const processRun = Bun.spawn(
            [
                'codex',
                'exec',
                '--skip-git-repo-check',
                '--ephemeral',
                '--ignore-user-config',
                '--sandbox',
                'read-only',
                ...config,
                '-c',
                'web_search="disabled"',
                '-c',
                'model_reasoning_effort="medium"',
                '-m',
                'gpt-6.3-astra',
                '--output-schema',
                schemaPath,
                '--json',
                '-',
            ],
            {
                cwd: tmpdir(),
                env: { PATH, HOME, CODEX_HOME },
                stdio: [Buffer.from(prompt + '\n' + JSON.stringify(packet)), 'pipe', 'ignore'],
                timeout: 100000,
            }
        );
        const lines = await new Response(processRun.stdout).text();
        if ((await processRun.exited) !== 0) {
            throw new Error('Astra failed. No checkpoint saved.');
        }
        const messages: string[] = [];
        for (const line of lines.trim().split('\n')) {
            const entry = JSON.parse(line);
            if (entry.type === 'item.completed') {
                if (entry.item.type === 'agent_message') {
                    messages.push(entry.item.text);
                } else if (entry.item.type !== 'reasoning') {
                    throw new Error('Unexpected tool activity.');
                }
            }
        }
        return JSON.parse(messages.at(-1) ?? '') as unknown;
    };

    return run;
}
