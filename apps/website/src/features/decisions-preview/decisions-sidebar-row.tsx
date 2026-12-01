import { Sidebar } from '@heroui-pro/react';
import { Chip, Spinner } from '@heroui/react';
import { CheckListIcon } from '@hugeicons-pro/core-stroke-rounded';
import { motion, useReducedMotion } from 'motion/react';
import { useLocation } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { usePressNavigationWith } from '../../hooks/shell/use-press-navigation.ts';
import { decisionTransition } from './decision-motion.ts';
import { decisionChatRoute, decisionsRoute } from './decisions-routes.ts';
import { useOpenDecisionCount, useStartedDecisions } from './decisions-store.ts';
import type { Decision } from './decisions.fixture.ts';

export function DecisionsSidebarRow({ slug }: { slug: string }) {
    const href = decisionsRoute(slug);
    const { pathname, search } = useLocation();
    const pressRef = usePressNavigationWith(useSidebarNavigate(), href);
    const count = useOpenDecisionCount();
    return (
        <Sidebar.Menu aria-label="Decisions">
            <Sidebar.MenuItem
                href={href}
                id="decisions"
                isCurrent={pathname === href && !search.includes('chat=')}
                ref={pressRef}
                textValue="Decisions"
            >
                <Sidebar.MenuIcon>
                    <Icon aria-hidden="true" icon={CheckListIcon} size={18} />
                </Sidebar.MenuIcon>
                <Sidebar.MenuItemContent>
                    <Sidebar.MenuLabel>Decisions</Sidebar.MenuLabel>
                    {count > 0 ? (
                        <Chip aria-label={`${count} open`} color="accent" size="sm" variant="soft">
                            {count}
                        </Chip>
                    ) : null}
                </Sidebar.MenuItemContent>
            </Sidebar.MenuItem>
        </Sidebar.Menu>
    );
}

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
