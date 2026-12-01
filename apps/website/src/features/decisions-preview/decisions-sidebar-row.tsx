import { Sidebar } from '@heroui-pro/react';
import { Badge, buttonVariants, Spinner, Tooltip } from '@heroui/react';
import { InboxIcon } from '@hugeicons-pro/core-stroke-rounded';
import { motion, useReducedMotion } from 'motion/react';
import { Link } from 'react-aria-components';
import { useLocation } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { usePressNavigationWith } from '../../hooks/shell/use-press-navigation.ts';
import { cn } from '../../lib/utils.ts';
import { inboxRoute } from '../servers/server-routes.ts';
import { decisionTransition } from './decision-motion.ts';
import { decisionChatRoute } from './decisions-routes.ts';
import { useOpenDecisionCount, useStartedDecisions } from './decisions-store.ts';
import type { Decision } from './decisions.fixture.ts';

export function InboxHeaderLink({ slug }: { slug: string }) {
    const href = inboxRoute(slug);
    const { pathname } = useLocation();
    const pressRef = usePressNavigationWith(useSidebarNavigate(), href);
    const count = useOpenDecisionCount();
    const isCurrent = pathname === href;
    return (
        <Badge.Anchor>
            <Tooltip>
                <Link
                    aria-current={isCurrent ? 'page' : undefined}
                    aria-label={count > 0 ? `Inbox, ${count} need you` : 'Inbox'}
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

export function DecisionStartedRows({ slug }: { slug: string }) {
    const started = useStartedDecisions();
    return started.map((decision) => (
        <StartedRow decision={decision} key={decision.id} slug={slug} />
    ));
}

function StartedRow({ decision, slug }: { decision: Decision; slug: string }) {
    const reducedMotion = useReducedMotion();
    const href = decisionChatRoute(slug, decision.id);
    const { pathname, search } = useLocation();
    const pressRef = usePressNavigationWith(useSidebarNavigate(), href);
    return (
        <motion.div
            animate={{ height: 'auto', opacity: 1, y: 0 }}
            initial={{ height: 0, opacity: 0, y: -6 }}
            style={{ overflow: 'hidden' }}
            transition={decisionTransition(reducedMotion, 0.32)}
        >
            <Sidebar.Menu aria-label={decision.question}>
                <Sidebar.MenuItem
                    href={href}
                    id={`started-${decision.id}`}
                    isCurrent={`${pathname}${search}` === href}
                    ref={pressRef}
                    textValue={decision.question}
                >
                    <Sidebar.MenuIcon>
                        <Spinner aria-label="Working" size="sm" />
                    </Sidebar.MenuIcon>
                    <Sidebar.MenuItemContent>
                        <Sidebar.MenuLabel>{decision.question}</Sidebar.MenuLabel>
                    </Sidebar.MenuItemContent>
                </Sidebar.MenuItem>
            </Sidebar.Menu>
        </motion.div>
    );
}
