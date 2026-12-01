import { Sidebar } from '@heroui-pro/react';
import { Chip } from '@heroui/react';
import { CheckListIcon } from '@hugeicons-pro/core-stroke-rounded';
import { useLocation } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { usePressNavigationWith } from '../../hooks/shell/use-press-navigation.ts';
import { serverRoute } from '../servers/server-routes.ts';
import { useOpenDecisionCount } from './decisions-store.ts';

export function DecisionsSidebarRow({ slug }: { slug: string }) {
    const href = `${serverRoute(slug)}/decisions`;
    const { pathname } = useLocation();
    const pressRef = usePressNavigationWith(useSidebarNavigate(), href);
    const count = useOpenDecisionCount();
    return (
        <Sidebar.Menu aria-label="Decisions">
            <Sidebar.MenuItem
                href={href}
                id="decisions"
                isCurrent={pathname === href}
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
