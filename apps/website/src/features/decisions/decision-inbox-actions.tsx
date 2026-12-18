import { Button, Kbd, Tooltip } from '@heroui/react';
import { BubbleChatIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { cn } from '../../lib/utils.ts';
import { optionKey } from './decision-copy.ts';

export function DecisionInboxActions({
    isSelected,
    isWriting,
    onAnswer,
    onSomethingElse,
    options,
    recommendedIndex,
}: {
    isSelected: boolean;
    isWriting: boolean;
    onAnswer: (optionIndex: number) => void;
    onSomethingElse: () => void;
    options: readonly string[];
    recommendedIndex: number;
}) {
    return (
        <div className="flex items-start gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                {options.map((option, index) => (
                    <Button
                        key={option}
                        onPress={() => onAnswer(index)}
                        size="md"
                        variant={index === recommendedIndex ? 'secondary' : 'tertiary'}
                    >
                        <Kbd aria-hidden="true" variant="light">
                            <Kbd.Content>
                                <span className="text-base">{optionKey(index)}</span>
                            </Kbd.Content>
                        </Kbd>
                        <span className="text-base">{option}</span>
                    </Button>
                ))}
            </div>
            <div
                className={cn(
                    'ms-auto flex shrink-0 items-center transition-opacity duration-150 group-focus-within/decision:opacity-100 group-hover/decision:opacity-100 motion-reduce:transition-none',
                    isSelected || isWriting ? 'opacity-100' : 'opacity-0'
                )}
            >
                <Tooltip>
                    <Button
                        aria-label="Something else"
                        isIconOnly
                        onPress={onSomethingElse}
                        size="md"
                        variant="ghost"
                    >
                        <Icon
                            aria-hidden="true"
                            className="text-muted"
                            icon={BubbleChatIcon}
                            size={16}
                        />
                    </Button>
                    <Tooltip.Content>Something else</Tooltip.Content>
                </Tooltip>
            </div>
        </div>
    );
}
