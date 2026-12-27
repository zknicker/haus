import { homedir } from 'node:os';
import { join } from 'node:path';

const version = '1.6.4';
const origin = `https://storage.googleapis.com/antigravity-public/antigravity-cli/${version}-4620199824064512`;

const builds: Readonly<Record<string, { path: string; sha512: string }>> = {
    'darwin-arm64': {
        path: 'darwin-arm/cli_mac_arm64.tar.gz',
        sha512: 'e250fdfbb7203499e66f1516668378a42695ce4500808cfc2bed571579c0f567d66fd7918c60782021685642cf4ac1ccb371f8785e5b3c69b6ea97b6b43c31e9',
    },
    'linux-arm64': {
        path: 'linux-arm/cli_linux_arm64.tar.gz',
        sha512: '4ccca64dd7eb8aafcc0513350f4d7f3b46c71c2a71751eca329a0c492b4c59fe627d9e741786dcba0fb02c70143747392eb1380573ce0629690868afee409265',
    },
    'linux-x64': {
        path: 'linux-x64/cli_linux_x64.tar.gz',
        sha512: 'ec5844c3130cd78b9ccdb10ec9bf6f6ec960933b4cc3efe7c23c6a80b4635591d2a4b3cc9d8e25c5afe0b60adddca3452cbea67112bade42f09240ad5e1d3272',
    },
};

const root =
    process.platform === 'darwin'
        ? join(homedir(), 'Library', 'Caches', 'haus', 'antigravity')
        : '/opt/haus/antigravity';

export function antigravityBuild() {
    const platform = `${process.platform}-${process.arch}`;
    const build = builds[platform];
    if (!build) {
        throw new Error(`Antigravity has no binary for ${platform}.`);
    }
    return { directory: join(root, version), sha512: build.sha512, url: `${origin}/${build.path}` };
}

export function antigravityBinary() {
    return join(antigravityBuild().directory, 'antigravity');
}
