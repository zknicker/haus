import { Label, ListBox } from '@heroui/react';
import { cn } from '../../lib/utils.ts';
import { optionLetter } from './decision-copy.ts';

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
        <ol aria-label="Options" className="flex flex-col gap-[3px] p-[3px]">
            {options.map((option, index) => (
                <li className="flex items-center px-[6px] py-[4.5px]" key={option}>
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
        <span className="flex min-w-0 items-center gap-3">
            <span
                aria-hidden="true"
                className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-md text-xs font-medium',
                    recommended
                        ? 'bg-accent-soft text-accent'
                        : 'border-separator text-muted border'
                )}
            >
                {optionLetter(index)}
            </span>
            <Label
                className={cn(
                    'text-sm',
                    muted ? 'text-muted' : 'text-foreground',
                    recommended && 'font-medium'
                )}
            >
                {label}
            </Label>
        </span>
    );
}
