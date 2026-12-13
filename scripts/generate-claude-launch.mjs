import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveDevPorts } from './dev-ports.mjs';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ports = resolveDevPorts({ repositoryRoot });

const launch = {
    version: '0.0.1',
    configurations: [
        {
            name: 'dev',
            runtimeExecutable: 'bun',
            runtimeArgs: ['run', 'dev'],
            port: Number(ports.websitePort),
        },
        {
            name: 'dev-app',
            runtimeExecutable: 'bun',
            runtimeArgs: ['run', 'dev-app'],
            port: Number(ports.websitePort),
        },
    ],
};

const outputPath = path.join(repositoryRoot, '.claude', 'launch.json');
mkdirSync(path.dirname(outputPath), { recursive: true });
writeFileSync(outputPath, `${JSON.stringify(launch, null, 2)}\n`);

process.stdout.write(`Wrote .claude/launch.json (website preview port ${ports.websitePort})\n`);
