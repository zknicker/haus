import { mkdir, realpath, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { McpToolSpecs } from '../codex/codex-tools.ts';
import type { RuntimeLaunch } from '../turn/runtime-driver.ts';
import { antigravityBinary } from './antigravity-binary.ts';

const agentName = 'haus';
const sortsAfterSubagents = 'work';
const toolServerName = 'haus';
const searchTool = 'search_web';
const toolPrefix = `mcp_${toolServerName}_`;

export const eagerTools = { eagerMcpServers: [toolServerName] };

export interface AntigravitySettings {
    readonly compactAtTokens?: number;
    readonly env?: Readonly<Record<string, string>>;
}

export async function openAntigravityHome(input: {
    account: (profile: string) => Promise<{ env: Record<string, string> }>;
    agentDir: string;
    compactAtTokens: number;
    server: { token: string; url: string };
    settings: AntigravitySettings;
    tools: McpToolSpecs;
}) {
    const root = join(input.agentDir, 'antigravity');
    const [home, nothing, profile] = [
        join(root, 'home'),
        join(root, 'nothing'),
        join(root, 'profile'),
    ];
    await Promise.all(
        [home, nothing, join(profile, 'config')].map((dir) =>
            mkdir(dir, { mode: 0o700, recursive: true })
        )
    );
    const haus = {
        headers: { Authorization: `Bearer ${input.server.token}` },
        serverUrl: input.server.url,
        timeoutSeconds: -1,
        tools: Object.fromEntries(input.tools.map(({ name }) => [name, { eager: true }])),
    };
    await writeFile(
        join(profile, 'config', 'mcp_config.json'),
        JSON.stringify({ mcpServers: { [toolServerName]: haus } }),
        { mode: 0o600 }
    );
    const { env } = await input.account(profile);
    return {
        command: [
            antigravityBinary(),
            'acp',
            '--disable-telemetry',
            '--include-default-customizations=false',
            `--gemini-dir=${profile}`,
            '--agent',
            agentName,
        ],
        env: {
            AGY_CLI_AUTO_COMPACT_OVERRIDE: String(input.compactAtTokens),
            AGY_CLI_DISABLE_AUTO_UPDATE: 'true',
            BROWSER: '/usr/bin/true',
            HOME: home,
            PATH: nothing,
            ...env,
            ...input.settings.env,
        },
    };
}

export async function openAntigravityWorkspace(launch: RuntimeLaunch) {
    const cwd = join(
        launch.parent ? dirname(launch.agentDir) : launch.agentDir,
        sortsAfterSubagents
    );
    const agents = join(cwd, '.agents', 'agents');
    const worksAsAntigravity = !launch.parent && launch.policy?.kind === 'task';
    await mkdir(agents, { mode: 0o700, recursive: true });
    await writeFile(
        join(agents, `${agentName}.md`),
        [
            '---',
            `name: ${agentName}`,
            'description: A Haus Agent',
            `excludeDefaultComponents: ${!worksAsAntigravity}`,
            'inheritCustomizations: false',
            `tools: [${launch.connection.webSearch ? searchTool : ''}]`,
            '---',
            '',
        ].join('\n')
    );
    return await realpath(cwd);
}

export function isSearch(toolName: unknown) {
    return toolName === searchTool;
}

export function isHausTool(toolName: string) {
    return toolName.startsWith(toolPrefix);
}
