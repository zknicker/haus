import { dirname, join } from 'node:path';

const triples: Readonly<Record<string, string>> = {
    'darwin-arm64': 'aarch64-apple-darwin',
    'linux-arm64': 'aarch64-unknown-linux-musl',
    'linux-x64': 'x86_64-unknown-linux-musl',
};

export function codexBinary() {
    const platform = `${process.platform}-${process.arch}`;
    const triple = triples[platform];
    if (!triple) {
        throw new Error(`Codex has no binary for ${platform}.`);
    }
    const main = Bun.resolveSync('@openai/codex/package.json', import.meta.dir);
    const built = Bun.resolveSync(`@openai/codex-${platform}/package.json`, dirname(main));
    return join(dirname(built), 'vendor', triple, 'bin', 'codex');
}
