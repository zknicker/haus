import { Button, Dropdown, Label, type Selection, Separator, Tooltip } from '@heroui/react';
import {
    EyeIcon,
    File01Icon,
    Link01Icon,
    MoreHorizontalIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import type { ReactNode } from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { writeClipboardText } from '../../lib/clipboard.ts';
import { formatHausResourceLink } from './haus-resource-link.ts';

const menuIconSize = 16;
const hiddenFilesKey = 'hidden';

export function showsHiddenFiles(keys: Selection) {
    return keys === 'all' || keys.has(hiddenFilesKey);
}

export function WorkspaceOptionsMenu({
    files,
    hostSections,
}: {
    files?: {
        includeHidden: boolean;
        onIncludeHiddenChange: (value: boolean) => void;
        selectedPath: null | string;
    };
    hostSections?: ReactNode;
}) {
    if (!(files || hostSections)) {
        return null;
    }
    return (
        <Dropdown>
            <Tooltip>
                <Button aria-label="Workspace options" isIconOnly size="sm" variant="ghost">
                    <Icon icon={MoreHorizontalIcon} size={menuIconSize} />
                </Button>
                <Tooltip.Content>More options</Tooltip.Content>
            </Tooltip>
            <Dropdown.Popover placement="bottom end">
                <Dropdown.Menu aria-label="Workspace options">
                    {files ? <WorkspaceFileSections {...files} /> : null}
                    {files && hostSections ? <Separator orientation="horizontal" /> : null}
                    {hostSections}
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}

function WorkspaceFileSections({
    includeHidden,
    onIncludeHiddenChange,
    selectedPath,
}: {
    includeHidden: boolean;
    onIncludeHiddenChange: (value: boolean) => void;
    selectedPath: null | string;
}) {
    return (
        <>
            <Dropdown.Section
                aria-label="View"
                onSelectionChange={(keys) => onIncludeHiddenChange(showsHiddenFiles(keys))}
                selectedKeys={includeHidden ? [hiddenFilesKey] : []}
                selectionMode="multiple"
            >
                <Dropdown.Item id={hiddenFilesKey} textValue="Show hidden files">
                    <Icon icon={EyeIcon} size={menuIconSize} />
                    <Label>Show hidden files</Label>
                    <Dropdown.ItemIndicator />
                </Dropdown.Item>
            </Dropdown.Section>
            <Separator orientation="horizontal" />
            <Dropdown.Section aria-label="File">
                <Dropdown.Item
                    id="copy-link"
                    isDisabled={!selectedPath}
                    onAction={() => copyFileText(selectedPath, 'link')}
                    textValue="Copy link"
                >
                    <Icon icon={Link01Icon} size={menuIconSize} />
                    <Label>Copy link</Label>
                </Dropdown.Item>
                <Dropdown.Item
                    id="copy-path"
                    isDisabled={!selectedPath}
                    onAction={() => copyFileText(selectedPath, 'path')}
                    textValue="Copy path"
                >
                    <Icon icon={File01Icon} size={menuIconSize} />
                    <Label>Copy path</Label>
                </Dropdown.Item>
            </Dropdown.Section>
        </>
    );
}

function copyFileText(path: null | string, kind: 'link' | 'path') {
    if (!path) {
        return;
    }
    void writeClipboardText(
        kind === 'link' ? formatHausResourceLink({ kind: 'workspaceFile', path }) : path
    );
}
