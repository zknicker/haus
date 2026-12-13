import { ItemCardGroup } from '@heroui-pro/react';
import { Button, Chip } from '@heroui/react';
import { useState } from 'react';
import { LoadingMark } from '../../../components/ui/loading-mark.tsx';
import { SettingsEmptyRow } from '../layout/settings-empty.tsx';
import { ConnectionSection } from './connection-section.tsx';
import type { McpConnection } from './mcp-server-shared.ts';

const collapsedToolCount = 8;

export function McpToolsSection({
    connection,
    pending,
    tools,
}: {
    connection: McpConnection;
    pending: boolean;
    tools: readonly string[];
}) {
    const [expanded, setExpanded] = useState(false);
    const collapsible = tools.length > collapsedToolCount;
    const shown = expanded || !collapsible ? tools : tools.slice(0, collapsedToolCount);

    return (
        <ConnectionSection
            count={connection.connected && tools.length > 0 ? tools.length : undefined}
            title="Tools"
            trailing={
                pending ? (
                    <span className="ms-2">
                        <LoadingMark color="accent" />
                    </span>
                ) : null
            }
        >
            {connection.connected && tools.length > 0 ? (
                <>
                    <ul aria-label="Tools" className="flex flex-wrap gap-1.5">
                        {shown.map((name) => (
                            <li key={name}>
                                <Chip size="sm" variant="soft">
                                    <Chip.Label>{name}</Chip.Label>
                                </Chip>
                            </li>
                        ))}
                    </ul>
                    {collapsible ? (
                        <Button
                            className="self-start"
                            onPress={() => setExpanded((value) => !value)}
                            size="sm"
                            variant="ghost"
                        >
                            {expanded ? 'Show less' : `Show all ${tools.length}`}
                        </Button>
                    ) : null}
                </>
            ) : (
                <ToolMessage connection={connection} pending={pending} />
            )}
        </ConnectionSection>
    );
}

function ToolMessage({ connection, pending }: { connection: McpConnection; pending: boolean }) {
    if (connection.connected && pending) {
        return null;
    }
    return (
        <ItemCardGroup>
            <SettingsEmptyRow>{toolMessage(connection)}</SettingsEmptyRow>
        </ItemCardGroup>
    );
}

function toolMessage(connection: McpConnection) {
    if (connection.connected) {
        return 'No tools reported.';
    }
    return connection.auth === 'none'
        ? 'Tools are unavailable right now.'
        : 'Tools appear once this connection is set up.';
}
