import type { ResolvedTheme } from '../../../components/theme-provider.tsx';
import { getSenderCssVar } from '../../rows/sender-color.ts';
import type { McpConnection } from './mcp-server-shared.ts';

export type ConnectionIcon =
    | { colorVar: string; kind: 'monogram'; letter: string }
    | { kind: 'image'; src: string };

export function connectionIcon(
    connection: Pick<McpConnection, 'icon' | 'id' | 'name'>,
    theme: ResolvedTheme
) {
    const src = connection.icon
        ? (connection.icon[theme] ?? connection.icon[theme === 'dark' ? 'light' : 'dark'])
        : null;
    if (src) {
        return { kind: 'image', src } satisfies ConnectionIcon;
    }
    return {
        colorVar: getSenderCssVar(connection.id),
        kind: 'monogram',
        letter: monogramLetter(connection.name),
    } satisfies ConnectionIcon;
}

function monogramLetter(name: string) {
    return [...name.trim()][0]?.toUpperCase() ?? '?';
}
