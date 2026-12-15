import { type ChipSourceConnection, connectionChips } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Separator } from '@heroui/react';
import { Fragment } from 'react';
import { connectionChipViews } from '../../mentions/connection-chip-views.tsx';
import { ConnectionSection } from './connection-section.tsx';

export function ConnectionChipsSection({ connection }: { connection: ChipSourceConnection }) {
    const chips = connectionChips.filter((chip) => chip.provides(connection));
    if (chips.length === 0) {
        return null;
    }

    return (
        <ConnectionSection title="In chat">
            <ItemCardGroup>
                {chips.map(({ description, kind, title }, index) => {
                    const { Sample } = connectionChipViews[kind];
                    return (
                        <Fragment key={kind}>
                            {index > 0 ? <Separator /> : null}
                            <ItemCard>
                                <ItemCard.Content>
                                    <ItemCard.Title>{title}</ItemCard.Title>
                                    <ItemCard.Description className="whitespace-normal">
                                        {description}
                                    </ItemCard.Description>
                                </ItemCard.Content>
                                <ItemCard.Action>
                                    <span className="text-base" inert>
                                        <Sample />
                                    </span>
                                </ItemCard.Action>
                            </ItemCard>
                        </Fragment>
                    );
                })}
            </ItemCardGroup>
        </ConnectionSection>
    );
}
