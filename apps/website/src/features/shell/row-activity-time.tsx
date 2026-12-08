import { Sidebar } from '@heroui-pro/react';
import { useRelativeNow } from '../../components/time/relative-time.tsx';
import { formatTimestamp } from '../../lib/format.ts';
import { taskAge } from '../tasks/tasks-page-model.ts';

export function RowActivityTime({ value }: { value: string | null }) {
    const now = useRelativeNow(60_000);
    return (
        <Sidebar.MenuChip className="row-activity-time">
            {value ? (
                <time dateTime={value} title={formatTimestamp(value)}>
                    {taskAge({ createdAt: value }, now)}
                </time>
            ) : null}
        </Sidebar.MenuChip>
    );
}
