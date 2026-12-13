import type { McpPreset } from '@haus/api';

const presetHeaders: Partial<Record<McpPreset, Readonly<Record<string, string>>>> = {
    github: {
        'X-MCP-Toolsets': 'default,actions,code_security,dependabot',
    },
};

export function mcpRequestHeaders(
    preset: McpPreset | null,
    stored: Readonly<Record<string, string>>
) {
    return { ...stored, ...(preset ? presetHeaders[preset] : undefined) } satisfies Record<
        string,
        string
    >;
}
