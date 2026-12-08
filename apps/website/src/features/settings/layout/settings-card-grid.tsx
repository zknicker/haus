import { ItemCard, ItemCardGroup, PressableFeedback } from '@heroui-pro/react';
import { Button } from '@heroui/react';
import type React from 'react';

export function SettingsCardGrid({
    action,
    children,
    count,
    footer,
    status,
    title,
}: {
    action?: React.ReactNode;
    children?: React.ReactNode;
    count?: number;
    footer?: React.ReactNode;
    status?: React.ReactNode;
    title: React.ReactNode;
}) {
    return (
        <ItemCardGroup className="item-card-group--catalog" variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>
                    {title}
                    {count === undefined ? null : (
                        <span className="text-muted ms-2 tabular-nums">
                            <span className="sr-only"> </span>
                            {count}
                        </span>
                    )}
                </ItemCardGroup.Title>
                {action}
            </ItemCardGroup.Header>
            {status ?? (
                <ItemCardGroup className="max-sm:grid-cols-1" columns={2} layout="grid">
                    {children}
                </ItemCardGroup>
            )}
            {footer}
        </ItemCardGroup>
    );
}

export function SettingsGridCard({
    children,
    label,
    onPress,
}: {
    children: React.ReactNode;
    label?: string;
    onPress: () => void;
}) {
    return (
        <ItemCard<'button'>
            aria-label={label}
            className="relative w-full min-w-0 cursor-(--cursor-interactive) overflow-hidden text-left"
            onClick={onPress}
            render={(props) => <button type="button" {...props} />}
            variant="transparent"
        >
            <PressableFeedback.Highlight />
            {children}
        </ItemCard>
    );
}

export function SettingsGridItem({ children }: { children: React.ReactNode }) {
    return (
        <ItemCard className="min-w-0" variant="transparent">
            {children}
        </ItemCard>
    );
}

export function SettingsCardGridMore({
    hiddenNames,
    onPress,
}: {
    hiddenNames: readonly string[];
    onPress: () => void;
}) {
    if (hiddenNames.length === 0) {
        return null;
    }
    return (
        <Button className="self-start" onPress={onPress} size="sm" variant="ghost">
            {seeMoreLabel(hiddenNames)}
        </Button>
    );
}

export function seeMoreLabel(names: readonly string[]): string {
    const [first, second] = names;
    if (names.length === 1) {
        return `See ${first}`;
    }
    if (names.length === 2) {
        return `See ${first} and ${second}`;
    }
    return `See ${first}, ${second}, and ${names.length - 2} more`;
}
