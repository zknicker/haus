import { ContextMenu } from '@heroui-pro/react';
import * as React from 'react';
import { type TabChatActions, useTabChatActions, useTabChatMenu } from './use-tab-chat-actions.tsx';
import { useWorkspaceTabMenu } from './use-workspace-tab-menu.ts';
import { WorkspaceTabPageItems, WorkspaceTabPlaceItems } from './workspace-tab-menu-items.tsx';

export function WorkspaceTabMenu({ children }: { children: React.ReactNode }) {
    const [target, setTarget] = React.useState<string | null>(null);
    const pending = React.useRef<string | null>(null);
    const chatActions = useTabChatActions();
    return (
        <>
            <ContextMenu
                onOpenChange={(open) => {
                    setTarget(open ? pending.current : null);
                }}
                open={target !== null}
            >
                <ContextMenu.Trigger className="flex min-w-0 flex-[0_1_auto]">
                    <div
                        className="contents"
                        onContextMenuCapture={(event) => {
                            pending.current =
                                (event.target as Element)
                                    .closest('[data-tab-id]')
                                    ?.getAttribute('data-tab-id') ?? null;
                        }}
                    >
                        {children}
                    </div>
                </ContextMenu.Trigger>
                <ContextMenu.Popover>
                    <WorkspaceTabMenuBody chatActions={chatActions} target={target} />
                </ContextMenu.Popover>
            </ContextMenu>
            {chatActions.dialogs}
        </>
    );
}

function WorkspaceTabMenuBody({
    chatActions,
    target,
}: {
    chatActions: TabChatActions;
    target: string | null;
}) {
    const model = useWorkspaceTabMenu(target);
    const chatMenu = useTabChatMenu(chatActions, model.single);
    return (
        <ContextMenu.Menu
            onAction={(key) => {
                if (target && !model.run(key)) {
                    chatMenu.onAction(key);
                }
            }}
        >
            <WorkspaceTabPageItems model={model} />
            {chatMenu.items}
            <ContextMenu.Separator />
            <WorkspaceTabPlaceItems model={model} />
        </ContextMenu.Menu>
    );
}
