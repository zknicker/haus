import { Kbd, Label, ListBox } from '@heroui/react';
import { optionKey } from './decision-copy.ts';

const somethingElse = 'something-else';

interface DecisionOptionsProps {
    options: readonly string[];
    recommendedIndex: number;
}

export function DecisionOptionList({
    isDisabled = false,
    onAnswer,
    onSomethingElse,
    options,
    recommendedIndex,
}: DecisionOptionsProps & {
    isDisabled?: boolean;
    onAnswer: (optionIndex: number) => void;
    onSomethingElse: () => void;
}) {
    return (
        <ListBox
            aria-label="Options"
            disabledKeys={isDisabled ? [...options.keys(), somethingElse] : undefined}
            onAction={(key) => (key === somethingElse ? onSomethingElse() : onAnswer(Number(key)))}
            selectionMode="none"
        >
            {options.map((option, index) => (
                <ListBox.Item id={index} key={option} textValue={option}>
                    <OptionRow
                        index={index}
                        label={option}
                        recommended={index === recommendedIndex}
                    />
                </ListBox.Item>
            ))}
            <ListBox.Item id={somethingElse} textValue="Something else">
                <OptionRow index={options.length} label="Something else" muted />
            </ListBox.Item>
        </ListBox>
    );
}

export function DecisionOptionSummary({ options, recommendedIndex }: DecisionOptionsProps) {
    return (
        <ol aria-label="Options" className="decision-options">
            {options.map((option, index) => (
                <li key={option}>
                    <OptionRow
                        index={index}
                        label={option}
                        recommended={index === recommendedIndex}
                    />
                </li>
            ))}
        </ol>
    );
}

function OptionRow({
    index,
    label,
    muted = false,
    recommended = false,
}: {
    index: number;
    label: string;
    muted?: boolean;
    recommended?: boolean;
}) {
    return (
        <>
            <Kbd aria-hidden="true" variant={recommended ? 'default' : 'light'}>
                <Kbd.Content>{optionKey(index)}</Kbd.Content>
            </Kbd>
            <Label className={muted ? 'text-muted' : undefined}>{label}</Label>
        </>
    );
}
