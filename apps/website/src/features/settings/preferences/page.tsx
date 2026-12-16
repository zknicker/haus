import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Separator, Switch } from '@heroui/react';
import { Fragment } from 'react';
import { useOpenLinksIn } from '../../../hooks/browser/open-links-preference.ts';
import { useIsDesktopApp } from '../../../hooks/shell/use-is-desktop-app.ts';
import { setShowClaimsInChat, useShowClaimsInChat } from '../../claims/show-claims-in-chat.ts';
import { HausVersionRow } from '../../updates/haus-version-summary.tsx';
import { useHausUpdate } from '../../updates/use-haus-update.ts';
import { SettingsPageColumn } from '../layout/settings-page-column.tsx';
import { SettingsPageHeader } from '../layout/settings-page-header.tsx';
import { OpenLinksInRow } from './links-section.tsx';
import { SidebarIdleRow } from './sidebar-idle-row.tsx';
import { TaskDeliveryRow } from './task-delivery-row.tsx';

export function PreferencesSettings() {
    const update = useHausUpdate();
    const desktop = useIsDesktopApp();
    const openLinksIn = useOpenLinksIn();
    const chatRows = [
        { id: 'claims', row: <ShowClaimsRow /> },
        { id: 'sidebar-idle', row: <SidebarIdleRow /> },
        { id: 'task-delivery', row: <TaskDeliveryRow /> },
        desktop ? { id: 'links', row: <OpenLinksInRow value={openLinksIn} /> } : null,
    ].filter((entry) => entry !== null);

    return (
        <SettingsPageColumn>
            <SettingsPageHeader title="Preferences" />
            <ItemCardGroup variant="transparent">
                <ItemCardGroup.Header>
                    <ItemCardGroup.Title>Chat</ItemCardGroup.Title>
                </ItemCardGroup.Header>
                <ItemCardGroup>
                    {chatRows.map(({ id, row }, index) => (
                        <Fragment key={id}>
                            {index > 0 ? <Separator /> : null}
                            {row}
                        </Fragment>
                    ))}
                </ItemCardGroup>
            </ItemCardGroup>
            <ItemCardGroup variant="transparent">
                <ItemCardGroup.Header>
                    <ItemCardGroup.Title>About</ItemCardGroup.Title>
                </ItemCardGroup.Header>
                <ItemCardGroup>
                    <HausVersionRow view={update.view} />
                </ItemCardGroup>
            </ItemCardGroup>
        </SettingsPageColumn>
    );
}

function ShowClaimsRow() {
    const showClaimsInChat = useShowClaimsInChat();

    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>Show claims in chat</ItemCard.Title>
                <ItemCard.Description className="whitespace-normal">
                    Shows Captains’ claims in chat, not only on the Tasks page.
                </ItemCard.Description>
            </ItemCard.Content>
            <ItemCard.Action>
                <Switch
                    aria-label="Show claims in chat"
                    isSelected={showClaimsInChat}
                    onChange={setShowClaimsInChat}
                >
                    <Switch.Content>
                        <Switch.Control>
                            <Switch.Thumb />
                        </Switch.Control>
                    </Switch.Content>
                </Switch>
            </ItemCard.Action>
        </ItemCard>
    );
}
