import { nativeTokens } from './haus-rules/native-tokens.mjs';
import { nativeRules } from './haus-rules/plugin.mjs';

const nativeExtension = /\.(?:swift|odin)$/u;
const nativeRoots = [
    'apps/nova',
    'packages/haus-kit',
    'experiments/haus-metal/gallery',
    'experiments/haus-metal/Sources/Gallery',
];

const listed = Bun.spawnSync([
    'git',
    'ls-files',
    '-co',
    '--exclude-standard',
    '-z',
    '--',
    ...nativeRoots,
]);
if (listed.exitCode !== 0) {
    throw new Error(new TextDecoder().decode(listed.stderr).trim() || 'git ls-files failed');
}

const paths = new Set(
    new TextDecoder()
        .decode(listed.stdout)
        .split('\0')
        .filter((path) => nativeExtension.test(path))
);
const tokensByPath = new Map();
for (const path of [...paths].sort()) {
    const file = Bun.file(path);
    if (await file.exists()) {
        tokensByPath.set(path, nativeTokens(path, await file.text()));
    }
}

const failures = Object.entries(nativeRules)
    .flatMap(([name, rule]) =>
        rule(tokensByPath).map((f) => `${f.path}:${f.line}: haus/${name} ${f.message}`)
    )
    .sort();

if (failures.length > 0) {
    console.error(failures.join('\n'));
    process.exitCode = 1;
} else {
    console.log(`Strata lint passed for ${tokensByPath.size} native files.`);
}
