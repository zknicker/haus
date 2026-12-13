import { ItemCard } from '@heroui-pro/react';
import { Button, Chip, type ChipProps, Tooltip } from '@heroui/react';
import { InformationCircleIcon } from '@hugeicons-pro/core-stroke-rounded';
import type React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';

export function SettingsRowTitle({ children, info }: { children: string; info: React.ReactNode }) {
    return (
        <div className="flex items-center gap-0.5">
            <ItemCard.Title>{children}</ItemCard.Title>
            <SettingsInfo label={`About ${children}`}>{info}</SettingsInfo>
        </div>
    );
}

export function SettingsStatusTitle({
    children,
    info,
    infoLabel,
    status,
}: {
    children: React.ReactNode;
    info?: React.ReactNode;
    infoLabel?: string;
    status: React.ReactNode;
}) {
    return (
        <div className="flex min-w-0 items-center gap-2">
            {info ? (
                <div className="flex min-w-0 items-center gap-0.5">
                    <ItemCard.Title>{children}</ItemCard.Title>
                    <SettingsInfo
                        label={
                            infoLabel ?? `About ${typeof children === 'string' ? children : 'this'}`
                        }
                    >
                        {info}
                    </SettingsInfo>
                </div>
            ) : (
                <ItemCard.Title>{children}</ItemCard.Title>
            )}
            {status}
        </div>
    );
}

export function SettingsStatusChip({
    children,
    color,
}: {
    children: React.ReactNode;
    color?: ChipProps['color'];
}) {
    return (
        <Chip className="shrink-0" color={color} size="sm" variant="soft">
            <Chip.Label>{children}</Chip.Label>
        </Chip>
    );
}

export function SettingsInfo({ children, label }: { children: React.ReactNode; label: string }) {
    return (
        <Tooltip delay={0}>
            <Button aria-label={label} isIconOnly size="sm" variant="ghost">
                <Icon aria-hidden="true" icon={InformationCircleIcon} size={16} />
            </Button>
            <Tooltip.Content>{children}</Tooltip.Content>
        </Tooltip>
    );
}
