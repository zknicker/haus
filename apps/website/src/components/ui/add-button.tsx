import type { ButtonProps } from '@heroui/react';
import { Add01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { IconAction } from './icon-action.tsx';

export function AddButton({
    label,
    target,
    ...press
}: Pick<ButtonProps, 'isDisabled' | 'isPending' | 'onPress'> & {
    label: string;
    target?: string;
}) {
    return (
        <IconAction
            {...press}
            icon={Add01Icon}
            label={label}
            spokenLabel={target ? `${label} to ${target}` : label}
            variant="secondary"
        />
    );
}
