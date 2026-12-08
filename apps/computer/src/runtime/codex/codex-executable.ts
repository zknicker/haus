import codexPackageJson from './pin/codex.package.json' with { type: 'text' };

export const CODEX_CLI_VERSION = '0.159.0';

export const codexPinManifest = codexPackageJson as unknown as string;
