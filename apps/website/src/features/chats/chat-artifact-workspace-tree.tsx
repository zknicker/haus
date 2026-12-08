import { FileTree } from '@heroui-pro/react';
import type { Selection } from '@heroui/react';
import { File01Icon, Folder01Icon, FolderOpenIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Collection } from 'react-aria-components';
import { Icon } from '../../components/ui/icon.tsx';
import type { WorkspaceTreeNode } from './chat-artifact-workspace-model.ts';

export function WorkspaceFileTree({
    expandedKeys,
    hasQuery,
    nodes,
    onExpandedChange,
    onSelectFile,
    onToggleDirectory,
    selectedPath,
}: {
    expandedKeys: ReadonlySet<string>;
    hasQuery: boolean;
    nodes: WorkspaceTreeNode[];
    onExpandedChange: (keys: ReadonlySet<string>) => void;
    onSelectFile: (path: string) => void;
    onToggleDirectory: (path: string) => void;
    selectedPath: null | string;
}) {
    const kindsById = React.useMemo(() => indexKinds(nodes), [nodes]);
    const selectedKeys = React.useMemo<Selection>(
        () => new Set(selectedPath ? [selectedPath] : []),
        [selectedPath]
    );
    const disabledKeys = React.useMemo(
        () => [...kindsById].flatMap(([id, kind]) => (kind === 'notice' ? [id] : [])),
        [kindsById]
    );
    const isPressRef = React.useRef(false);
    const renderNode = React.useCallback(
        function renderNode(node: WorkspaceTreeNode): React.ReactElement {
            if (node.kind !== 'directory') {
                return (
                    <FileTree.Item
                        icon={node.kind === 'file' ? fileIcon : undefined}
                        id={node.id}
                        textValue={node.name}
                        title={
                            node.kind === 'notice' ? (
                                <span className={noticeToneClass[node.tone]}>{node.name}</span>
                            ) : (
                                node.name
                            )
                        }
                    />
                );
            }
            return (
                <FileTree.Item
                    hasChildItems={!hasQuery || node.children.length > 0}
                    icon={directoryIcon}
                    id={node.id}
                    textValue={node.name}
                    title={node.name}
                >
                    {node.children.length > 0 ? (
                        <Collection items={node.children}>{renderNode}</Collection>
                    ) : null}
                </FileTree.Item>
            );
        },
        [hasQuery]
    );

    return (
        <div
            className="contents"
            onClickCapture={() => {
                isPressRef.current = true;
            }}
            onKeyDownCapture={(event) => {
                isPressRef.current = pressKeys.has(event.key);
            }}
            onPointerDownCapture={() => {
                isPressRef.current = true;
            }}
        >
            <FileTree
                aria-label="Workspace files"
                className="h-full min-h-0 w-full flex-1"
                disabledKeys={disabledKeys}
                expandedKeys={expandedKeys}
                items={nodes}
                onExpandedChange={(keys) => onExpandedChange(new Set([...keys].map(String)))}
                onSelectionChange={(keys) => {
                    if (keys === 'all') {
                        return;
                    }
                    const path = [...keys].map(String).at(0);
                    const kind = path ? kindsById.get(path) : undefined;
                    if (!path || kind === undefined) {
                        return;
                    }
                    if (kind === 'directory') {
                        if (isPressRef.current) {
                            onToggleDirectory(path);
                        }
                    } else if (kind === 'file' && path !== selectedPath) {
                        onSelectFile(path);
                    }
                }}
                renderEmptyState={() => (hasQuery ? 'No matching files' : 'No files')}
                selectedKeys={selectedKeys}
                selectionBehavior="replace"
                selectionMode="single"
            >
                {renderNode}
            </FileTree>
        </div>
    );
}

const pressKeys = new Set(['Enter', ' ']);

function indexKinds(
    nodes: WorkspaceTreeNode[],
    index = new Map<string, WorkspaceTreeNode['kind']>()
) {
    for (const node of nodes) {
        index.set(node.id, node.kind);
        if (node.kind === 'directory') {
            indexKinds(node.children, index);
        }
    }
    return index;
}

const noticeToneClass = { danger: 'text-danger', muted: undefined } as const;

const directoryIcon = ({ isExpanded }: { isExpanded: boolean }) => (
    <Icon icon={isExpanded ? FolderOpenIcon : Folder01Icon} />
);

const fileIcon = <Icon icon={File01Icon} />;
