import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { codexModel } from './codex-catalog.ts';

const disabledFeatures = [
    'apps',
    'browser_use',
    'computer_use',
    'concurrent_reasoning_summaries',
    'goals',
    'hooks',
    'image_generation',
    'incremental_tools',
    'multi_agent',
    'plugins',
    'shell_tool',
    'skill_mcp_dependency_install',
    'sleep_tool',
    'tool_suggest',
    'unbounded_connection_retries',
    'unified_exec',
    'view_image',
] as const;

const toolsToken = 'HAUS_TOOLS_TOKEN';
const longestToolCallSeconds = 86_400;

const environments = 'include_local = false\ndefault = "none"\n';

export interface CodexSettings {
    readonly compactAtTokens?: number;
    readonly origin?: string;
}

export async function openCodexHome(
    launch: {
        agentDir: string;
        modelId: string;
        tools: { token: string; url: string };
        webSearch: boolean;
    },
    settings: CodexSettings
) {
    const home = join(launch.agentDir, 'codex');
    const cwd = join(home, 'empty');
    const env = {
        CODEX_EXEC_SERVER_URL: 'none',
        CODEX_HOME: home,
        [toolsToken]: launch.tools.token,
        HOME: home,
        PATH: process.env.PATH ?? '',
    };
    await mkdir(cwd, { mode: 0o700, recursive: true });
    const { baseInstructions, catalog, ...context } = await codexModel(launch.modelId, env);
    const catalogPath = join(home, 'models.json');
    await Promise.all([
        writeFile(catalogPath, catalog),
        writeFile(
            join(home, 'config.toml'),
            codexConfig({
                ...settings,
                catalogPath,
                toolsUrl: launch.tools.url,
                webSearch: launch.webSearch,
            })
        ),
        writeFile(join(home, 'environments.toml'), environments),
    ]);
    return { baseInstructions, context, cwd, env };
}

function codexConfig(
    input: CodexSettings & { catalogPath: string; toolsUrl: string; webSearch: boolean }
) {
    return [
        ...(input.origin
            ? [
                  `chatgpt_base_url = ${JSON.stringify(`${input.origin}/backend-api`)}`,
                  `openai_base_url = ${JSON.stringify(`${input.origin}/v1`)}`,
              ]
            : []),
        ...(input.compactAtTokens
            ? [`model_auto_compact_token_limit = ${input.compactAtTokens}`]
            : []),
        'cli_auth_credentials_store = "ephemeral"',
        'include_environment_context = false',
        'include_permissions_instructions = false',
        `model_catalog_json = ${JSON.stringify(input.catalogPath)}`,
        'model_reasoning_summary = "auto"',
        'project_doc_max_bytes = 0',
        `web_search = "${input.webSearch ? 'live' : 'disabled'}"`,
        '[analytics]',
        'enabled = false',
        '[agents]',
        'interrupt_message = false',
        '[feedback]',
        'enabled = false',
        '[mcp_servers.haus]',
        `bearer_token_env_var = "${toolsToken}"`,
        'default_tools_approval_mode = "approve"',
        'omit_tools_from = ["deferred"]',
        'required = true',
        'supports_parallel_tool_calls = true',
        `tool_timeout_sec = ${longestToolCallSeconds}`,
        `url = ${JSON.stringify(input.toolsUrl)}`,
        '[skills]',
        'include_instructions = false',
        '[skills.bundled]',
        'enabled = false',
        '[tools.experimental_request_user_input]',
        'enabled = false',
        '[features]',
        ...disabledFeatures.map((feature) => `${feature} = false`),
        '',
    ].join('\n');
}
