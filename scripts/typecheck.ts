const workspaces = [
    'apps/server',
    'apps/runner',
    ...Array.from(new Bun.Glob('packages/*/tsconfig.json').scanSync('.'), (file) =>
        file.slice(0, -'/tsconfig.json'.length)
    ),
];

async function checkNext() {
    for (let directory = workspaces.shift(); directory; directory = workspaces.shift()) {
        const child = Bun.spawn(['bun', 'run', 'typecheck'], {
            cwd: directory,
            stdout: 'inherit',
            stderr: 'inherit',
        });
        if ((await child.exited) !== 0) {
            console.error('Typecheck failed in', directory);
            process.exitCode = 1;
        }
    }
}
await Promise.all(Array.from({ length: 3 }, checkNext));
