import { Button, Tooltip } from '@heroui/react';
import { Add01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { TooltipGroupContent } from '../../components/ui/tooltip-group.tsx';

export function HeaderAddButton({
    label,
    onPress,
    variant,
}: {
    label: string;
    onPress?: () => void;
    variant: 'primary' | 'secondary';
}) {
    return (
        <Tooltip closeDelay={0} delay={600}>
            <Button
                aria-label={label}
                data-header-action="add"
                data-shape="round"
                isIconOnly
                onPress={onPress}
                size="sm"
                variant={variant}
            >
                <Icon aria-hidden="true" icon={Add01Icon} size={18} />
            </Button>
            <TooltipGroupContent placement="bottom">{label}</TooltipGroupContent>
        </Tooltip>
    );
}
