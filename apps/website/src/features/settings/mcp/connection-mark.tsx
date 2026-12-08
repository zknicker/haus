import { useResolvedThemeOptional } from '../../../components/theme-provider.tsx';
import { connectionIcon } from './connection-icon.ts';
import type { McpConnection } from './mcp-server-shared.ts';

export function ConnectionGlyph({ connection }: { connection: ConnectionMarkSubject }) {
    const icon = connectionIcon(connection, useResolvedThemeOptional());

    if (icon.kind === 'image') {
        return (
            <img alt="" className="connection-mark__image" height={32} src={icon.src} width={32} />
        );
    }
    return (
        <span className="text-sm font-medium" style={{ color: `var(${icon.colorVar})` }}>
            {icon.letter}
        </span>
    );
}

export type ConnectionMarkSubject = Pick<McpConnection, 'icon' | 'id' | 'name'>;
