import { Chip } from '@heroui/react';
import { Globe02Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';

export function PublicLinkMark() {
    return (
        <span aria-label="Public link" className="text-muted flex shrink-0" role="img">
            <Icon icon={Globe02Icon} size={14} />
        </span>
    );
}

export function PublicLinkChip() {
    return (
        <Chip size="sm" variant="soft">
            <Icon icon={Globe02Icon} size={12} />
            <Chip.Label>Public link</Chip.Label>
        </Chip>
    );
}
