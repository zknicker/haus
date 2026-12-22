import { Button, Dropdown, Label } from '@heroui/react';
import { MoreHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../../components/ui/icon.tsx';
import { PageTopbar } from '../../shell/shell-topbar.tsx';
import { RecordHeader, RecordMark } from '../layout/record-header.tsx';
import { SettingsInfo } from '../layout/settings-row-title.tsx';
import { ConnectionGlyph } from './connection-mark.tsx';
import type { McpConnection } from './mcp-server-shared.ts';

export function ConnectionDetailHeader({
    connection,
    onRemove,
}: {
    connection: McpConnection;
    onRemove: () => void;
}) {
    return (
        <>
            <PageTopbar>
                <ConnectionBandMenu name={connection.name} onRemove={onRemove} />
            </PageTopbar>
            <RecordHeader
                icon={
                    <RecordMark>
                        <ConnectionGlyph connection={connection} />
                    </RecordMark>
                }
                info={
                    connection.summary ? (
                        <SettingsInfo label={`About ${connection.name}`}>
                            {connection.summary}
                        </SettingsInfo>
                    ) : null
                }
                title={connection.name}
            />
        </>
    );
}

function ConnectionBandMenu({ name, onRemove }: { name: string; onRemove: () => void }) {
    return (
        <Dropdown>
            <Button aria-label={`${name} actions`} isIconOnly size="sm" variant="ghost">
                <Icon aria-hidden="true" icon={MoreHorizontalIcon} size={16} />
            </Button>
            <Dropdown.Popover placement="bottom end">
                <Dropdown.Menu>
                    <Dropdown.Item
                        id="remove"
                        onAction={onRemove}
                        textValue="Remove from Haus"
                        variant="danger"
                    >
                        <Label>Remove from Haus</Label>
                    </Dropdown.Item>
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}
