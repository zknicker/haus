import type { McpPreset } from '@haus/api';
import { githubConnection } from '../github/github-connection.ts';
import type { BuiltInConnection } from './built-in-connection.ts';

export const builtInConnections: readonly BuiltInConnection[] = [githubConnection];

const byPreset: ReadonlyMap<McpPreset, BuiltInConnection> = new Map(
    builtInConnections.map((connection) => [connection.preset, connection])
);

export function builtInConnection(preset: McpPreset | null) {
    return (preset ? byPreset.get(preset) : undefined) satisfies BuiltInConnection | undefined;
}
