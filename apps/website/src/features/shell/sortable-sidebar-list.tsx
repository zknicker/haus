import {
    closestCenter,
    DndContext,
    type DragEndEvent,
    DragOverlay,
    type DragStartEvent,
    PointerSensor,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Sidebar } from '@heroui-pro/react';
import { useReducedMotion } from 'framer-motion';
import * as React from 'react';
import { channelListModifiers } from './channel-drag-modifiers.ts';
import {
    keyboardReorderAnnouncement,
    type ReorderNoun,
    reorderAnnouncements,
    reorderInstructions,
} from './reorder-announcements.ts';
import { orderSidebarIds } from './sidebar-order.ts';
import {
    type KeyboardCommand,
    type SortableSidebarItem,
    SortableSidebarRowContext,
    keyboardCommand,
} from './use-sortable-sidebar-row.ts';
import './sortable-sidebar-list.css';

const accessibilityByNoun = {
    captain: {
        announcements: reorderAnnouncements('captain'),
        screenReaderInstructions: reorderInstructions('captain'),
    },
    project: {
        announcements: reorderAnnouncements('project'),
        screenReaderInstructions: reorderInstructions('project'),
    },
} as const satisfies Record<ReorderNoun, object>;
// WARNING: keep module-level; a new options object per render re-renders every sortable row.
const pointerSensorOptions = { activationConstraint: { distance: 3 } };

export function SortableSidebarList({
    children,
    ids,
    label,
    noun,
    onReorder,
    renderOverlay,
}: {
    children: (id: string) => React.ReactNode;
    ids: readonly string[];
    label: string;
    noun: ReorderNoun;
    onReorder: (nextIds: readonly string[]) => void;
    renderOverlay: (id: string) => React.ReactNode;
}) {
    const [activeId, setActiveId] = React.useState<string | null>(null);
    const [keyboardDrag, setKeyboardDrag] = React.useState<SortableSidebarItem | null>(null);
    const [previewIds, setPreviewIds] = React.useState<readonly string[] | null>(null);
    const [keyboardAnnouncement, setKeyboardAnnouncement] = React.useState('');
    // WARNING: SortableContext keys on this array's identity; a new array re-renders every row.
    const orderedIds = React.useMemo(
        () => (previewIds ? orderSidebarIds(ids, previewIds) : [...ids]),
        [ids, previewIds]
    );
    const sensors = useSensors(useSensor(PointerSensor, pointerSensorOptions));
    const shouldReduceMotion = useReducedMotion() === true;
    const announce = (name: string, step: Parameters<typeof keyboardReorderAnnouncement>[2]) =>
        setKeyboardAnnouncement(keyboardReorderAnnouncement(noun, name, step));

    const handleDragStart = ({ active }: DragStartEvent) => {
        setActiveId(String(active.id));
    };
    const handleDragEnd = ({ active, over }: DragEndEvent) => {
        setActiveId(null);
        if (!over || active.id === over.id) {
            return;
        }
        const previousIndex = orderedIds.indexOf(String(active.id));
        const nextIndex = orderedIds.indexOf(String(over.id));
        if (previousIndex === -1 || nextIndex === -1) {
            return;
        }
        onReorder(arrayMove(orderedIds, previousIndex, nextIndex));
    };
    const runKeyboardCommand = (item: SortableSidebarItem, command: KeyboardCommand) => {
        if (command === 'pick-up') {
            setKeyboardDrag(item);
            announce(item.name, { kind: 'pick-up' });
            return;
        }
        if (!keyboardDrag || keyboardDrag.id !== item.id) {
            return;
        }
        if (command === 'cancel') {
            setPreviewIds(null);
            setKeyboardDrag(null);
            announce(keyboardDrag.name, { kind: 'cancel' });
            return;
        }
        if (command === 'drop') {
            if (previewIds) {
                onReorder(orderedIds);
            }
            setPreviewIds(null);
            setKeyboardDrag(null);
            announce(keyboardDrag.name, { kind: 'drop' });
            return;
        }
        const currentIndex = orderedIds.indexOf(item.id);
        const nextIndex = Math.max(
            0,
            Math.min(orderedIds.length - 1, currentIndex + (command === 'move-down' ? 1 : -1))
        );
        if (currentIndex === nextIndex) {
            return;
        }
        const nextIds = arrayMove(orderedIds, currentIndex, nextIndex);
        setPreviewIds(nextIds);
        announce(keyboardDrag.name, {
            kind: 'move',
            position: nextIndex + 1,
            total: nextIds.length,
        });
    };
    const latestCommand = React.useRef(runKeyboardCommand);
    React.useLayoutEffect(() => {
        latestCommand.current = runKeyboardCommand;
    });
    const handleKeyboardCommand = React.useCallback(
        (item: SortableSidebarItem, command: KeyboardCommand) =>
            latestCommand.current(item, command),
        []
    );
    const rowContext = React.useMemo(
        () => ({
            keyboardDragId: keyboardDrag?.id ?? null,
            onKeyboardCommand: handleKeyboardCommand,
        }),
        [handleKeyboardCommand, keyboardDrag?.id]
    );

    React.useEffect(() => {
        if (!keyboardDrag) {
            return;
        }
        if (!ids.includes(keyboardDrag.id)) {
            handleKeyboardCommand(keyboardDrag, 'cancel');
            return;
        }
        const handleActiveDragKey = (event: KeyboardEvent) => {
            if (event.key === 'Tab') {
                handleKeyboardCommand(keyboardDrag, 'cancel');
                return;
            }
            const command = keyboardCommand(event.key, true);
            if (!command) {
                return;
            }
            // WARNING: HeroUI's Tree captures arrows; a picked-up row must stop them here first.
            event.preventDefault();
            event.stopImmediatePropagation();
            handleKeyboardCommand(keyboardDrag, command);
        };
        const cancelOnPointerDown = () => handleKeyboardCommand(keyboardDrag, 'cancel');
        window.addEventListener('keydown', handleActiveDragKey, true);
        window.addEventListener('pointerdown', cancelOnPointerDown, true);
        return () => {
            window.removeEventListener('keydown', handleActiveDragKey, true);
            window.removeEventListener('pointerdown', cancelOnPointerDown, true);
        };
    }, [handleKeyboardCommand, ids, keyboardDrag]);

    return (
        <DndContext
            accessibility={accessibilityByNoun[noun]}
            collisionDetection={closestCenter}
            modifiers={channelListModifiers}
            onDragCancel={() => setActiveId(null)}
            onDragEnd={handleDragEnd}
            onDragStart={handleDragStart}
            sensors={sensors}
        >
            <SortableContext items={orderedIds} strategy={verticalListSortingStrategy}>
                <SortableSidebarRowContext value={rowContext}>
                    <Sidebar.Menu aria-label={label}>{orderedIds.map(children)}</Sidebar.Menu>
                </SortableSidebarRowContext>
            </SortableContext>
            <DragOverlay
                dropAnimation={
                    shouldReduceMotion
                        ? null
                        : { duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' }
                }
                modifiers={channelListModifiers}
            >
                {activeId ? (
                    <div className="sidebar__menu-item sortable-sidebar-overlay shadow-surface ring-accent-foreground ring-1">
                        <div className="sidebar__menu-item-content">{renderOverlay(activeId)}</div>
                    </div>
                ) : null}
            </DragOverlay>
            <span aria-live="assertive" className="sr-only">
                {keyboardAnnouncement}
            </span>
        </DndContext>
    );
}
