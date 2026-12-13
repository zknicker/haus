import { cn } from '../../lib/utils.ts';
import { EntityAvatar } from './entity-avatar.tsx';

export function EntityName({
    avatarUrl,
    className,
    name,
    size = 20,
}: {
    avatarUrl?: string | null;
    className?: string;
    name: string;
    size?: number;
}) {
    return (
        <span className={cn('flex min-w-0 items-center gap-2', className)}>
            <EntityAvatar className="shrink-0" name={name} size={size} src={avatarUrl ?? null} />
            <span className="min-w-0 truncate">{name}</span>
        </span>
    );
}
