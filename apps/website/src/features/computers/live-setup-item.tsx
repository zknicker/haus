import { ItemCard } from '@heroui-pro/react';
import { BrowserIcon, ComputerIcon, Tick02Icon } from '@hugeicons-pro/core-stroke-rounded';
import { type ReactNode, useEffect, useRef } from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { SettingsRowError } from '../settings/layout/settings-text.tsx';

export function LiveSetupItem({
    surface,
    description,
    error,
    children,
}: {
    surface: 'browser' | 'desktop';
    description: string;
    error?: string;
    children?: ReactNode;
}) {
    const row = useRef<HTMLDivElement>(null);
    useEffect(function restoreDialogFocus() {
        if (document.activeElement === document.body) {
            row.current?.closest<HTMLElement>('[role="dialog"]')?.focus();
        }
    });
    const browser = surface === 'browser';
    return (
        <ItemCard ref={row}>
            <ItemCard.Icon>
                <Icon icon={browser ? BrowserIcon : ComputerIcon} />
            </ItemCard.Icon>
            <ItemCard.Content>
                <ItemCard.Title>{browser ? 'Chrome tab' : 'Entire screen'}</ItemCard.Title>
                <ItemCard.Description aria-live="polite" className="whitespace-normal">
                    {description}
                </ItemCard.Description>
                <SettingsRowError>{error}</SettingsRowError>
            </ItemCard.Content>
            {children ? <ItemCard.Action>{children}</ItemCard.Action> : null}
        </ItemCard>
    );
}

export function LiveReady() {
    return (
        <span role="status" className="text-muted flex items-center gap-1 text-sm">
            <Icon className="text-success" icon={Tick02Icon} size={16} />
            Ready
        </span>
    );
}
