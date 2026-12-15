import { connectionPresets, type McpConnection, merchBaseMcpUrl } from '@haus/api';

export { connectionPresets };

export function recommendedPresets(connections: readonly Pick<McpConnection, 'preset' | 'url'>[]) {
    return connectionPresets.filter(
        (preset) =>
            !connections.some((connection) =>
                preset.id === 'merchbase'
                    ? connection.url === merchBaseMcpUrl
                    : connection.preset === preset.id
            )
    );
}
