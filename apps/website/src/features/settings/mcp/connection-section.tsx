import { ItemCardGroup } from '@heroui-pro/react';
import type { IconSvgElement } from '@hugeicons/react';
import type { ReactNode } from 'react';
import { Icon } from '../../../components/ui/icon.tsx';

export function ConnectionSection({
    action,
    children,
    count,
    description,
    icon,
    title,
    trailing,
}: {
    action?: ReactNode;
    children: ReactNode;
    count?: number;
    description?: ReactNode;
    icon?: IconSvgElement;
    title: string;
    trailing?: ReactNode;
}) {
    return (
        <ItemCardGroup className="item-card-group--section" variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>
                    {icon ? (
                        <Icon
                            aria-hidden="true"
                            className="text-muted me-2 inline-block align-[-0.125em]"
                            icon={icon}
                            size={16}
                        />
                    ) : null}
                    {title}
                    {count === undefined ? null : (
                        <span className="text-muted ms-2 tabular-nums">
                            <span className="sr-only"> </span>
                            {count}
                        </span>
                    )}
                    {trailing}
                </ItemCardGroup.Title>
                {description ? (
                    <ItemCardGroup.Description>{description}</ItemCardGroup.Description>
                ) : null}
                {action}
            </ItemCardGroup.Header>
            {children}
        </ItemCardGroup>
    );
}
