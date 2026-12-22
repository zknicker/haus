import { Button, type ButtonProps, Tooltip } from '@heroui/react';
import type * as React from 'react';
import { Icon } from './icon.tsx';

export function IconAction({
    icon,
    label,
    spokenLabel = label,
    variant = 'ghost',
    ...press
}: Pick<ButtonProps, 'isDisabled' | 'isPending' | 'onPress' | 'variant'> & {
    icon: React.ComponentProps<typeof Icon>['icon'];
    label: string;
    spokenLabel?: string;
}) {
    return (
        <Tooltip delay={0}>
            <Button {...press} aria-label={spokenLabel} isIconOnly size="sm" variant={variant}>
                <Icon aria-hidden="true" icon={icon} size={16} />
            </Button>
            <Tooltip.Content>{label}</Tooltip.Content>
        </Tooltip>
    );
}
