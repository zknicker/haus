import { Breadcrumbs, Button, Dropdown, Label, SearchField, Toolbar } from '@heroui/react';
import { EyeIcon, FilterHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import { createContext, type ReactNode, useContext } from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { PageToolbar } from '../shell/page-toolbar.tsx';
import { SectionBar } from '../shell/section-header.tsx';
import { PageTopbar } from '../shell/shell-topbar.tsx';
import { WorkspaceOptionsMenu } from './chat-artifact-workspace-options-menu.tsx';

interface WorkspaceFilterProps {
    includeHidden: boolean;
    onIncludeHiddenChange: (value: boolean) => void;
}

interface WorkspaceSearchProps extends WorkspaceFilterProps {
    onQueryChange: (value: string) => void;
    query: string;
}

interface WorkspacePageToolbarProps extends Partial<WorkspaceFilterProps> {
    children?: ReactNode;
    leading?: ReactNode;
    menuSections?: ReactNode;
    onCloseFile?: () => void;
    placement?: WorkspaceBarPlacement;
    selectedPath: null | string;
    title?: null | string;
}

export type WorkspaceBarPlacement = 'band' | 'column' | 'page';

interface OpenFile {
    close?: () => void;
    path: null | string;
}

const OpenFileContext = createContext<OpenFile>({ path: null });

export function WorkspacePageToolbar({
    children,
    includeHidden = false,
    leading,
    onCloseFile,
    onIncludeHiddenChange,
    placement = 'page',
    selectedPath,
    title = 'Workspace',
    menuSections,
}: WorkspacePageToolbarProps) {
    const label = selectedPath ?? title;
    const start =
        leading ??
        (label ? (
            <span className="text-muted min-w-0 truncate text-sm" title={label}>
                {label}
            </span>
        ) : null);
    const tools = (
        <Toolbar aria-label="Workspace tools" className="shrink-0">
            {children}
            <WorkspaceOptionsMenu
                files={
                    onIncludeHiddenChange
                        ? { includeHidden, onIncludeHiddenChange, selectedPath }
                        : undefined
                }
                hostSections={menuSections}
            />
        </Toolbar>
    );
    const bandRow = (
        <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center">{start}</div>
            {tools}
        </div>
    );
    return (
        <OpenFileContext.Provider value={{ close: onCloseFile, path: selectedPath }}>
            {placement === 'band' ? (
                <PageTopbar>{bandRow}</PageTopbar>
            ) : placement === 'column' ? (
                <SectionBar>{bandRow}</SectionBar>
            ) : (
                <PageToolbar>
                    <div className="flex min-w-0 flex-1 items-center ps-1">{start}</div>
                    {tools}
                </PageToolbar>
            )}
        </OpenFileContext.Provider>
    );
}

export function WorkspaceRootCrumb({ children }: { children: ReactNode }) {
    const { close, path } = useContext(OpenFileContext);
    return <Breadcrumbs.Item onPress={path ? close : undefined}>{children}</Breadcrumbs.Item>;
}

export function WorkspaceOpenFileCrumb() {
    const { path } = useContext(OpenFileContext);
    return path ? <Breadcrumbs.Item>{path}</Breadcrumbs.Item> : null;
}

export function WorkspacePageRailSearch({
    onBandLine = false,
    onQueryChange,
    query,
}: Pick<WorkspaceSearchProps, 'onQueryChange' | 'query'> & {
    onBandLine?: boolean;
}) {
    return (
        <div
            className={
                onBandLine
                    ? 'flex h-[var(--app-shell-band-height)] shrink-0 items-center px-2'
                    : 'shrink-0 p-2'
            }
        >
            <WorkspaceSearch className="w-full" onQueryChange={onQueryChange} query={query} />
        </div>
    );
}

export function WorkspaceRailToolbar({
    includeHidden,
    onIncludeHiddenChange,
    onQueryChange,
    query,
}: WorkspaceSearchProps) {
    return (
        <div className="flex shrink-0 flex-row items-center gap-1 p-2">
            <WorkspaceSearch
                className="min-w-0 flex-1"
                onQueryChange={onQueryChange}
                query={query}
            />
            <WorkspaceFilter
                includeHidden={includeHidden}
                onIncludeHiddenChange={onIncludeHiddenChange}
                variant="secondary"
            />
        </div>
    );
}

function WorkspaceSearch({
    className,
    onQueryChange,
    query,
}: {
    className: string;
    onQueryChange: (value: string) => void;
    query: string;
}) {
    return (
        <SearchField
            aria-label="Search files"
            className={className}
            onChange={onQueryChange}
            value={query}
            variant="secondary"
        >
            <SearchField.Group>
                <SearchField.SearchIcon />
                <SearchField.Input placeholder="Search files" />
                <SearchField.ClearButton />
            </SearchField.Group>
        </SearchField>
    );
}

function WorkspaceFilter({
    includeHidden,
    onIncludeHiddenChange,
    variant = 'ghost',
}: WorkspaceFilterProps & { variant?: 'ghost' | 'secondary' }) {
    return (
        <Dropdown>
            <Button
                aria-label="Filter files"
                isIconOnly
                size="sm"
                variant={includeHidden ? 'secondary' : variant}
            >
                <Icon icon={FilterHorizontalIcon} />
            </Button>
            <Dropdown.Popover placement="bottom end">
                <Dropdown.Menu
                    onSelectionChange={(keys) =>
                        onIncludeHiddenChange(keys === 'all' || keys.has('hidden'))
                    }
                    selectedKeys={includeHidden ? new Set(['hidden']) : new Set()}
                    selectionMode="multiple"
                >
                    <Dropdown.Item id="hidden" textValue="Hidden files">
                        <Icon icon={EyeIcon} size={16} />
                        <Label>Hidden files</Label>
                        <Dropdown.ItemIndicator />
                    </Dropdown.Item>
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}
