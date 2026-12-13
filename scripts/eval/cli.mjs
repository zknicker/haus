import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { cases, parseEvalArgs } from './args.mjs';
import { regrade } from './grade.mjs';

try {
    const options = parseEvalArgs(process.argv.slice(2));
    if (options.list) {
        for (const [name, description] of Object.entries(cases)) {
            console.log(name.padEnd(18), description);
        }
        console.log(
            'bun run eval <case> [--model runtime/model] [--baseline revision] [--passes N]\nbun run eval --regrade <directory>'
        );
    } else if (options.regrade) {
        process.exitCode = await regrade(options.regrade);
    } else {
        const dir = path.resolve(
            '.context/evals',
            options.name,
            new Date().toISOString().replaceAll(':', '-')
        );
        const result = spawnSync(
            'varlock',
            ['run', '--', 'bun', 'scripts/eval/live.mjs', dir, ...process.argv.slice(2)],
            { stdio: 'inherit' }
        );
        if (result.error) {
            throw result.error;
        }
        process.exitCode = result.status === 0 ? await regrade(dir) : 2;
    }
} catch (error) {
    console.error(error.message);
    process.exitCode = 2;
}
