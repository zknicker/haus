import { Badge, buttonVariants, Tooltip } from '@heroui/react';
import { InboxIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Link } from 'react-aria-components';
import { useLocation } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { useOpenDecisionCount } from '../../hooks/decisions/use-open-decisions.ts';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { usePressNavigationWith } from '../../hooks/shell/use-press-navigation.ts';
import { cn } from '../../lib/utils.ts';
import { inboxRoute } from '../servers/server-routes.ts';

export function InboxHeaderLink({ serverId, slug }: { serverId: string; slug: string }) {
    const href = inboxRoute(slug);
    const { pathname } = useLocation();
    const pressRef = usePressNavigationWith(useSidebarNavigate(), href);
    const count = useOpenDecisionCount(serverId) ?? 0;
    const isCurrent = pathname === href;
    return (
        <Badge.Anchor>
            <Tooltip>
                <Link
                    aria-current={isCurrent ? 'page' : undefined}
                    aria-label={
                        count > 0
                            ? `Inbox, ${count} ${count === 1 ? 'Decision' : 'Decisions'}`
                            : 'Inbox'
                    }
                    className={cn(inboxLinkClass, isCurrent && 'bg-default')}
                    href={href}
                    ref={pressRef}
                >
                    <Icon
                        aria-hidden="true"
                        className={isCurrent ? 'text-foreground' : 'text-muted'}
                        icon={InboxIcon}
                    />
                </Link>
                <Tooltip.Content>Inbox</Tooltip.Content>
            </Tooltip>
            {count > 0 ? (
                <Badge className="tabular-nums" color="accent" size="sm">
                    {count}
                </Badge>
            ) : null}
        </Badge.Anchor>
    );
}

const inboxLinkClass = buttonVariants({ isIconOnly: true, size: 'sm', variant: 'ghost' });
