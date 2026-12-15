import { Button, Kbd, Label } from '@heroui/react';
import { Edit02Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { optionKey } from './decision-copy.ts';

interface DecisionOptionsProps {
    options: readonly string[];
    recommendedIndex: number;
}

export function DecisionButtons({
    isDisabled,
    onAnswer,
    onWrite,
    options,
    recommendedIndex,
}: DecisionOptionsProps & {
    isDisabled: boolean;
    onAnswer: (optionIndex: number) => void;
    onWrite: () => void;
}) {
    return (
        <div className="decision-buttons flex min-w-0 flex-wrap gap-1.5">
            {options.map((option, index) => (
                <Button
                    aria-label={index === recommendedIndex ? `${option} (recommended)` : option}
                    isDisabled={isDisabled}
                    key={option}
                    onPress={() => onAnswer(index)}
                    size="sm"
                    variant={index === recommendedIndex ? 'secondary' : 'tertiary'}
                >
                    <span>{option}</span>
                </Button>
            ))}
            <Button isDisabled={isDisabled} onPress={onWrite} size="sm" variant="tertiary">
                Write a reply
                <Icon aria-hidden="true" icon={Edit02Icon} size={14} />
            </Button>
        </div>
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
    recommended = false,
}: {
    index: number;
    label: string;
    recommended?: boolean;
}) {
    return (
        <>
            <Kbd aria-hidden="true" variant={recommended ? 'default' : 'light'}>
                <Kbd.Content>{optionKey(index)}</Kbd.Content>
            </Kbd>
            <Label>{label}</Label>
        </>
    );
}
