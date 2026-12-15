import { Sidebar } from '@heroui-pro/react';
import type { ReactNode } from 'react';
import { RowIndicator } from '../shell/row-status.tsx';

export function TaskDisclosure({
    children,
    count,
    expanded,
    onToggle,
    title,
    unreadCount,
}: {
    children: ReactNode;
    count: number;
    expanded: boolean;
    onToggle: () => void;
    title: string;
    unreadCount: number;
}) {
    const action = expanded ? 'Hide' : 'Show';
    const state = unreadCount > 0 ? `, ${unreadCount} unread` : children ? ', working' : '';
    return (
        <div className="task-disclosure">
            <Sidebar.MenuAction
                aria-expanded={expanded}
                aria-label={`${action} ${count} ${count === 1 ? 'subtask' : 'subtasks'} for ${title}${state}`}
                onPress={onToggle}
            >
                <RowIndicator unreadCount={unreadCount}>{children}</RowIndicator>
                {!expanded && !unreadCount && !children ? (
                    <span className="task-disclosure__count">{count}</span>
                ) : null}
                <svg
                    aria-hidden="true"
                    className="task-disclosure__route"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    viewBox="0 0 16 16"
                >
                    <rect x="1.75" y="1.75" width="3.5" height="3.5" rx="1" />
                    <path
                        pathLength="1"
                        d="M7.5 3.5H10a2.25 2.25 0 0 1 0 4.5H6a2.25 2.25 0 0 0 0 4.5h2.5"
                    />
                    <rect x="10.75" y="10.75" width="3.5" height="3.5" rx="1" />
                </svg>
            </Sidebar.MenuAction>
        </div>
    );
}

export function TaskRails({ rails }: { rails: readonly boolean[] }) {
    return (
        <span aria-hidden="true" className="task-rails">
            {rails.map((continues, depth) => (
                <span className="task-rails__level" data-continues={continues} key={depth}>
                    {depth === rails.length - 1 ? (
                        <svg
                            fill="none"
                            width="12"
                            height="10"
                            stroke="currentColor"
                            viewBox="0 0 12 10"
                        >
                            <path d="M.5 0v2.1c0 1.5.7 2.6 2.1 3.3L10.5 9.5" />
                        </svg>
                    ) : null}
                </span>
            ))}
        </span>
    );
}
