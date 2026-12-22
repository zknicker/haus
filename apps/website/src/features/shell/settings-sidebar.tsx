import { Sidebar } from '@heroui-pro/react';
import { SearchField } from '@heroui/react';
import { Search01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { serverSettingsSectionRoute } from '../servers/server-routes.ts';
import { type SettingsRouteTab, settingsNavGroups } from '../settings/layout/navigation.ts';
import { SettingsEmptyState } from '../settings/layout/settings-empty.tsx';
import {
    SettingsRailRouter,
    useSettingsRailNavigate,
    useSettingsExit,
    useSettingsRailTabId,
} from './settings-rail-router.tsx';
import { ShellSidebarPageContent } from './shell-sidebar.tsx';
import { SidebarBackToChatRow } from './sidebar-settings-action.tsx';

export function SettingsSidebar({
    backRoute,
    canOperate,
    currentSection,
    slug,
}: {
    backRoute: string;
    canOperate: boolean;
    currentSection: SettingsRouteTab | undefined;
    slug: string;
}) {
    const [query, setQuery] = React.useState('');
    const groups = settingsNavGroups({ canOperate, query });
    const railTabId = useSettingsRailTabId();
    const exitSettings = useSettingsExit(slug, backRoute);
    return (
        <SettingsRailRouter>
            <div
                className="settings-rail settings-rail-lead flex shrink-0 flex-col gap-1 px-3 pb-2"
                data-source-tab-id={railTabId ?? undefined}
            >
                <SidebarBackToChatRow onBack={exitSettings} route={backRoute} />
                <SettingsSearch
                    firstRoute={firstRoute(groups, slug)}
                    onChange={setQuery}
                    query={query}
                />
            </div>
            <ShellSidebarPageContent className="settings-rail pt-3" sourceTabId={railTabId}>
                {groups.map((group) => (
                    <Sidebar.Group key={group.id}>
                        <Sidebar.GroupLabel>{group.label}</Sidebar.GroupLabel>
                        <Sidebar.Menu aria-label={group.label}>
                            {group.matches.map(({ item, row }) => (
                                <Sidebar.MenuItem
                                    className="scroll-my-8"
                                    href={serverSettingsSectionRoute(slug, item.id)}
                                    id={item.id}
                                    isCurrent={item.id === currentSection}
                                    key={item.id}
                                    ref={item.id === currentSection ? showRow : undefined}
                                    textValue={item.label}
                                >
                                    <Sidebar.MenuIcon>
                                        <Icon aria-hidden="true" icon={item.icon} />
                                    </Sidebar.MenuIcon>
                                    <Sidebar.MenuItemContent>
                                        <Sidebar.MenuLabel>{item.label}</Sidebar.MenuLabel>
                                        {row ? <Sidebar.MenuChip>{row}</Sidebar.MenuChip> : null}
                                    </Sidebar.MenuItemContent>
                                </Sidebar.MenuItem>
                            ))}
                        </Sidebar.Menu>
                    </Sidebar.Group>
                ))}
                {groups.length === 0 ? (
                    <SettingsEmptyState role="status" title="No settings match" />
                ) : null}
            </ShellSidebarPageContent>
        </SettingsRailRouter>
    );
}

function showRow(row: HTMLElement | null) {
    row?.scrollIntoView({ block: 'nearest' });
}

function SettingsSearch({
    firstRoute,
    onChange,
    query,
}: {
    firstRoute: string | null;
    onChange: (query: string) => void;
    query: string;
}) {
    const navigate = useSettingsRailNavigate();
    return (
        <Sidebar.Group>
            <SearchField
                aria-label="Search settings"
                fullWidth
                onChange={onChange}
                onSubmit={() => {
                    if (firstRoute) {
                        navigate(firstRoute);
                        onChange('');
                    }
                }}
                value={query}
            >
                <SearchField.Group>
                    <SearchField.SearchIcon>
                        <Icon icon={Search01Icon} />
                    </SearchField.SearchIcon>
                    <SearchField.Input placeholder="Search settings" />
                    <SearchField.ClearButton />
                </SearchField.Group>
            </SearchField>
        </Sidebar.Group>
    );
}

function firstRoute(groups: ReturnType<typeof settingsNavGroups>, slug: string) {
    const first = groups[0]?.matches[0];
    return first ? serverSettingsSectionRoute(slug, first.item.id) : null;
}
