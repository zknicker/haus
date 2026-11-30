import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import {
    Checkbox,
    CheckboxGroup,
    Description,
    Form,
    Label,
    Separator,
    Spinner,
} from '@heroui/react';
import { Fragment } from 'react';
import { SettingsEmptyRow } from '../settings/layout/settings-empty.tsx';
import { RepoFolderDisclosure } from '../settings/repos/repo-folder-disclosure.tsx';
import { FolderPathField } from './folder-path-field.tsx';
import {
    checkoutLink,
    checkoutLinkText,
    type LinkCheckouts,
    type LinkCheckoutsEvent,
    linkOutcomeText,
} from './link-checkouts.ts';

export function LinkCheckoutsBody({
    canAddToServer,
    formId,
    onStep,
    onSubmit,
    picks,
    state,
}: {
    canAddToServer: boolean;
    formId: string;
    onStep: (event: LinkCheckoutsEvent) => void;
    onSubmit: () => void;
    picks: boolean;
    state: LinkCheckouts;
}) {
    return (
        <Form
            className="flex flex-col gap-4"
            id={formId}
            onSubmit={(event) => {
                event.preventDefault();
                onSubmit();
            }}
        >
            {state.kind === 'choose' || state.kind === 'scanning' ? (
                <>
                    <FolderPathField
                        error={state.kind === 'choose' ? state.invalid : null}
                        isDisabled={state.kind === 'scanning'}
                        label="Folder to scan"
                        onChange={(path) => onStep({ path, type: 'change' })}
                        path={state.path}
                        picks={picks}
                    />
                    <Description>
                        Haus links the folder itself when it is a GitHub checkout, else the
                        checkouts directly inside it. <RepoFolderDisclosure />
                    </Description>
                </>
            ) : null}
            {state.kind === 'results' || state.kind === 'linking' ? (
                <ScanResults canAddToServer={canAddToServer} onStep={onStep} state={state} />
            ) : null}
            {state.kind === 'linked' ? (
                <ItemCardGroup>
                    {state.outcomes.map((outcome, index) => (
                        <Fragment key={outcome.path}>
                            {index > 0 ? <Separator /> : null}
                            <ItemCard>
                                <ItemCard.Content>
                                    <ItemCard.Title>
                                        {outcome.status === 'refused'
                                            ? outcome.path
                                            : outcome.repository}
                                    </ItemCard.Title>
                                    <ItemCard.Description>
                                        {linkOutcomeText(outcome)}
                                    </ItemCard.Description>
                                </ItemCard.Content>
                            </ItemCard>
                        </Fragment>
                    ))}
                </ItemCardGroup>
            ) : null}
            {state.kind === 'failed' ? (
                <ItemCardGroup>
                    <ItemCard>
                        <ItemCard.Content>
                            <ItemCard.Title>
                                {state.back.kind === 'choose' ? 'Could not scan' : 'Could not link'}
                            </ItemCard.Title>
                            <ItemCard.Description>{state.message}</ItemCard.Description>
                        </ItemCard.Content>
                    </ItemCard>
                </ItemCardGroup>
            ) : null}
            {state.kind === 'scanning' ? (
                <ItemCardGroup>
                    <ItemCard>
                        <ItemCard.Content>
                            <ItemCard.Title aria-live="polite">Scanning</ItemCard.Title>
                            <ItemCard.Description>{state.path}</ItemCard.Description>
                        </ItemCard.Content>
                        <ItemCard.Action>
                            <Spinner size="sm" />
                        </ItemCard.Action>
                    </ItemCard>
                </ItemCardGroup>
            ) : null}
        </Form>
    );
}

function ScanResults({
    canAddToServer,
    onStep,
    state,
}: {
    canAddToServer: boolean;
    onStep: (event: LinkCheckoutsEvent) => void;
    state: Extract<LinkCheckouts, { kind: 'linking' | 'results' }>;
}) {
    if (state.scan.checkouts.length === 0) {
        return (
            <ItemCardGroup>
                <SettingsEmptyRow>No GitHub checkouts in {state.scan.path}.</SettingsEmptyRow>
            </ItemCardGroup>
        );
    }
    return (
        <CheckboxGroup
            isDisabled={state.kind === 'linking'}
            name="checkouts"
            onChange={(selected) => onStep({ selected, type: 'select' })}
            value={[...state.selected]}
        >
            <Label>Checkouts in {state.scan.path}</Label>
            {state.scan.checkouts.map((checkout) => {
                const link = checkoutLink(checkout, canAddToServer);
                const note = checkoutLinkText(link, checkout.repository);
                return (
                    <Checkbox
                        isDisabled={!link.selectable}
                        key={checkout.path}
                        value={checkout.path}
                    >
                        <Checkbox.Content>
                            <Checkbox.Control>
                                <Checkbox.Indicator />
                            </Checkbox.Control>
                            {checkout.repository}
                        </Checkbox.Content>
                        <Description>
                            {note ? `${checkout.path} · ${note}` : checkout.path}
                        </Description>
                    </Checkbox>
                );
            })}
        </CheckboxGroup>
    );
}
