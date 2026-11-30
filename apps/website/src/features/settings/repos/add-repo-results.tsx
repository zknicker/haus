import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, Separator } from '@heroui/react';
import { Fragment } from 'react';
import { SettingsEmptyRow } from '../layout/settings-empty.tsx';
import { SettingsFact, SettingsRowError } from '../layout/settings-text.tsx';
import { type AddRepoPicker, type AddRepoRow, blockedPickerText } from './add-repo-picker.ts';

export function AddRepoResults({
    onAdd,
    onRetry,
    picker,
}: {
    onAdd: (repository: string) => void;
    onRetry: () => void;
    picker: AddRepoPicker;
}) {
    switch (picker.kind) {
        case 'idle':
            return null;
        case 'error':
            return (
                <ItemCardGroup>
                    <ItemCard>
                        <ItemCard.Content>
                            <ItemCard.Title>Repositories unavailable</ItemCard.Title>
                            <ItemCard.Description>{picker.message}</ItemCard.Description>
                        </ItemCard.Content>
                        <ItemCard.Action>
                            <Button onPress={onRetry} size="sm" variant="secondary">
                                Try again
                            </Button>
                        </ItemCard.Action>
                    </ItemCard>
                </ItemCardGroup>
            );
        case 'blocked':
            return (
                <ItemCardGroup>
                    <SettingsEmptyRow>{blockedPickerText[picker.reason]}</SettingsEmptyRow>
                </ItemCardGroup>
            );
        case 'empty':
            return (
                <ItemCardGroup>
                    <SettingsEmptyRow>
                        {picker.query
                            ? `No repositories match “${picker.query}”.`
                            : 'The Haus GitHub App reaches no repositories yet.'}
                    </SettingsEmptyRow>
                </ItemCardGroup>
            );
        case 'searching':
        case 'results':
            return (
                <ItemCardGroup aria-busy={picker.kind === 'searching'}>
                    {picker.rows.map((row, index) => (
                        <Fragment key={row.repository}>
                            {index > 0 ? <Separator /> : null}
                            <ReachableRow onAdd={onAdd} row={row} />
                        </Fragment>
                    ))}
                    {picker.kind === 'results' && picker.truncated ? (
                        <>
                            <Separator />
                            <SettingsEmptyRow>Search to see more repositories.</SettingsEmptyRow>
                        </>
                    ) : null}
                </ItemCardGroup>
            );
    }
}

function ReachableRow({ onAdd, row }: { onAdd: (repository: string) => void; row: AddRepoRow }) {
    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>{row.repository}</ItemCard.Title>
                <ItemCard.Description>{row.private ? 'Private' : 'Public'}</ItemCard.Description>
                <SettingsRowError>{row.message}</SettingsRowError>
            </ItemCard.Content>
            <ItemCard.Action>
                {row.status === 'on-server' || row.status === 'added' ? (
                    <SettingsFact>
                        {row.status === 'added' ? 'Added' : 'On this Server'}
                    </SettingsFact>
                ) : (
                    <Button
                        aria-label={`Add ${row.repository}`}
                        isPending={row.status === 'adding'}
                        onPress={() => onAdd(row.repository)}
                        size="sm"
                        variant="secondary"
                    >
                        {row.status === 'failed' ? 'Try again' : 'Add'}
                    </Button>
                )}
            </ItemCard.Action>
        </ItemCard>
    );
}
