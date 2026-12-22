import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, Separator } from '@heroui/react';
import { Add01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Fragment } from 'react';
import { IconAction } from '../../../components/ui/icon-action.tsx';
import { LoadingMark } from '../../../components/ui/loading-mark.tsx';
import { SettingsEmptyRow } from '../layout/settings-empty.tsx';
import { SettingsFact } from '../layout/settings-text.tsx';
import { type AddRepoPicker, type AddRepoRow, blockedPickerText } from './add-repo-picker.ts';

interface AddRepoResultsProps {
    onAdd: (repository: string) => void;
    onRetry: () => void;
    picker: AddRepoPicker;
}

export function AddRepoResults(props: AddRepoResultsProps) {
    return (
        <div className="h-[calc((var(--spacing)*6+var(--button-height-sm))*6+var(--hairline-width,1px)*5)]">
            {props.picker.kind === 'loading' ? (
                <div className="grid h-full place-items-center">
                    <LoadingMark aria-hidden />
                </div>
            ) : (
                <ItemCardGroup className="max-h-full snap-y snap-mandatory overflow-y-auto">
                    <AddRepoRows {...props} picker={props.picker} />
                </ItemCardGroup>
            )}
        </div>
    );
}

function AddRepoRows({
    onAdd,
    onRetry,
    picker,
}: Omit<AddRepoResultsProps, 'picker'> & {
    picker: Exclude<AddRepoPicker, { kind: 'loading' }>;
}) {
    switch (picker.kind) {
        case 'error':
            return (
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
            );
        case 'blocked':
            return <SettingsEmptyRow>{blockedPickerText[picker.reason]}</SettingsEmptyRow>;
        case 'empty':
            return (
                <SettingsEmptyRow>
                    {picker.query
                        ? `No repositories match “${picker.query}”.`
                        : 'The Haus GitHub App reaches no repositories yet.'}
                </SettingsEmptyRow>
            );
        case 'results':
            return (
                <>
                    {picker.rows.map((row, index) => (
                        <Fragment key={row.repository}>
                            {index > 0 ? <Separator /> : null}
                            <ReachableRow onAdd={onAdd} row={row} />
                        </Fragment>
                    ))}
                    {picker.truncated ? (
                        <>
                            <Separator />
                            <SettingsEmptyRow>Search to see more repositories.</SettingsEmptyRow>
                        </>
                    ) : null}
                </>
            );
    }
}

function ReachableRow({ onAdd, row }: { onAdd: (repository: string) => void; row: AddRepoRow }) {
    return (
        <ItemCard className="snap-start">
            <ItemCard.Content>
                <ItemCard.Title>{row.name}</ItemCard.Title>
            </ItemCard.Content>
            <ItemCard.Action className="flex min-h-(--button-height-sm) items-center">
                {row.isAdded ? (
                    <SettingsFact>Added</SettingsFact>
                ) : (
                    <IconAction
                        icon={Add01Icon}
                        label="Add"
                        onPress={() => onAdd(row.repository)}
                        spokenLabel={`Add ${row.repository}`}
                        variant="secondary"
                    />
                )}
            </ItemCard.Action>
        </ItemCard>
    );
}
