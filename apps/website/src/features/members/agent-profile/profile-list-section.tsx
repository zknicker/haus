import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import type * as React from 'react';

export function ProfileListSection({
    action,
    children,
    count,
    title,
}: {
    action?: React.ReactNode;
    children: React.ReactNode;
    count?: number;
    title: string;
}) {
    return (
        <ItemCardGroup className="item-card-group--profile" variant="transparent">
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
            <ItemCardGroup className="overflow-hidden">{children}</ItemCardGroup>
        </ItemCardGroup>
    );
}

function ProfileListSectionEmpty({ children }: { children: React.ReactNode }) {
    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Description>{children}</ItemCard.Description>
            </ItemCard.Content>
        </ItemCard>
    );
}

ProfileListSection.Empty = ProfileListSectionEmpty;
