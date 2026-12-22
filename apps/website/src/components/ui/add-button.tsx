import { Button, type ButtonProps, Tooltip } from '@heroui/react';
import { Add01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from './icon.tsx';

export function AddButton({
    isDisabled,
    isPending,
    label,
    onPress,
    target,
}: Pick<ButtonProps, 'isDisabled' | 'isPending' | 'onPress'> & {
    label: string;
    target?: string;
}) {
    return (
        <Tooltip delay={0}>
            <Button
                aria-label={target ? `${label} to ${target}` : label}
                isDisabled={isDisabled}
                isIconOnly
                isPending={isPending}
                onPress={onPress}
                size="sm"
                variant="secondary"
            >
                <Icon aria-hidden="true" icon={Add01Icon} size={16} />
            </Button>
            <Tooltip.Content>{label}</Tooltip.Content>
        </Tooltip>
    );
}
