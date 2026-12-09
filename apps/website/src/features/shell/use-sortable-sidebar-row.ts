import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useReducedMotion } from 'framer-motion';
import * as React from 'react';

export type KeyboardCommand = NonNullable<ReturnType<typeof keyboardCommand>>;

export interface SortableSidebarItem {
    id: string;
    name: string;
}

export interface SortableSidebarRowContextValue {
    keyboardDragId: string | null;
    onKeyboardCommand: (item: SortableSidebarItem, command: KeyboardCommand) => void;
}

export const SortableSidebarRowContext = React.createContext<SortableSidebarRowContextValue | null>(
    null
);

export function useSortableSidebarRow(id: string, name: string) {
    const context = React.useContext(SortableSidebarRowContext);
    if (!context) {
        throw new Error('useSortableSidebarRow needs a SortableSidebarList.');
    }
    const keyboardActive = context.keyboardDragId === id;
    const onKeyboardCommand = context.onKeyboardCommand;
    const shouldReduceMotion = useReducedMotion() === true;
    const {
        attributes,
        isDragging,
        listeners,
        setActivatorNodeRef,
        setNodeRef,
        transform,
        transition,
    } = useSortable({
        animateLayoutChanges: () => !shouldReduceMotion,
        data: { name },
        id,
        transition: shouldReduceMotion
            ? null
            : { duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
    });
    // WARNING: React Aria mounts rows a pass late; hold the element in state, a ref binds nothing.
    const [row, setRow] = React.useState<HTMLDivElement | null>(null);
    const ref = React.useCallback(
        (node: HTMLDivElement | null) => {
            setRow(node);
            setNodeRef(node);
            setActivatorNodeRef(node);
        },
        [setActivatorNodeRef, setNodeRef]
    );
    const gesture = React.useRef({ id, keyboardActive, listeners, name, onKeyboardCommand });
    React.useLayoutEffect(() => {
        gesture.current = { id, keyboardActive, listeners, name, onKeyboardCommand };
    });

    React.useEffect(() => {
        if (!row) {
            return;
        }
        const handlePointerDown = (event: PointerEvent) => {
            gesture.current.listeners?.onPointerDown?.({ nativeEvent: event });
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            const current = gesture.current;
            const command = keyboardCommand(event.key, current.keyboardActive);
            if (!command) {
                return;
            }
            event.preventDefault();
            current.onKeyboardCommand({ id: current.id, name: current.name }, command);
        };
        row.addEventListener('keydown', handleKeyDown);
        // WARNING: capture, so the drag sensor arms before press navigation re-renders the row.
        row.addEventListener('pointerdown', handlePointerDown, true);
        return () => {
            row.removeEventListener('keydown', handleKeyDown);
            row.removeEventListener('pointerdown', handlePointerDown, true);
        };
    }, [row]);

    return {
        ariaDescribedBy: attributes['aria-describedby'],
        className: 'sortable-sidebar-row',
        ref,
        style: {
            opacity: isDragging ? 0 : undefined,
            transform: isDragging ? undefined : CSS.Transform.toString(transform),
            transition,
        } satisfies React.CSSProperties,
    };
}

export function keyboardCommand(key: string, active: boolean) {
    if (key === ' ') {
        return active ? ('drop' as const) : ('pick-up' as const);
    }
    if (!active) {
        return null;
    }
    if (key === 'ArrowDown') {
        return 'move-down' as const;
    }
    if (key === 'ArrowUp') {
        return 'move-up' as const;
    }
    return key === 'Escape' ? ('cancel' as const) : null;
}
