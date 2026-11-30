import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Separator } from '@heroui/react';
import { GithubIcon } from '@hugeicons-pro/core-solid-rounded';
import { RepositoryIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Fragment } from 'react';
import { useParams } from 'react-router-dom';
import { serverSettingsSectionRoute } from '../../servers/server-routes.ts';
import { SettingsLinkRow } from '../layout/settings-link-row.tsx';
import { SettingsPageColumn } from '../layout/settings-page-column.tsx';
import { SettingsPageHeader } from '../layout/settings-page-header.tsx';
import { SettingsFact } from '../layout/settings-text.tsx';

export function GitSettings() {
    const { slug = '' } = useParams();
    return (
        <SettingsPageColumn>
            <SettingsPageHeader title="Git" />
            {gitSections.map((section) => (
                <ItemCardGroup key={section.title} variant="transparent">
                    <ItemCardGroup.Header>
                        <ItemCardGroup.Title>{section.title}</ItemCardGroup.Title>
                    </ItemCardGroup.Header>
                    <ItemCardGroup>
                        {section.facts.map((fact, index) => (
                            <Fragment key={fact.title}>
                                {index > 0 ? <Separator /> : null}
                                <ItemCard>
                                    <ItemCard.Content>
                                        <ItemCard.Title>{fact.title}</ItemCard.Title>
                                        {fact.description ? (
                                            <ItemCard.Description className="whitespace-normal">
                                                {fact.description}
                                            </ItemCard.Description>
                                        ) : null}
                                    </ItemCard.Content>
                                    <ItemCard.Action>
                                        <SettingsFact
                                            className={fact.mono ? 'font-mono' : undefined}
                                        >
                                            {fact.value}
                                        </SettingsFact>
                                    </ItemCard.Action>
                                </ItemCard>
                            </Fragment>
                        ))}
                    </ItemCardGroup>
                </ItemCardGroup>
            ))}
            <SettingsLinkRow icon={GithubIcon} to={serverSettingsSectionRoute(slug, 'github')}>
                Pushes and pull requests go through the Haus GitHub App
            </SettingsLinkRow>
            <SettingsLinkRow icon={RepositoryIcon} to={serverSettingsSectionRoute(slug, 'repos')}>
                Manage the repositories Captains can check out
            </SettingsLinkRow>
        </SettingsPageColumn>
    );
}

const gitSections: ReadonlyArray<{
    facts: ReadonlyArray<{ description?: string; mono?: boolean; title: string; value: string }>;
    title: string;
}> = [
    {
        facts: [
            {
                description: 'Each Captain works on its own branch under this prefix.',
                mono: true,
                title: 'Branch prefix',
                value: 'haus/',
            },
            {
                title: 'Commit author',
                value: 'Haus bot, requester co-author',
            },
        ],
        title: 'Captains',
    },
];
