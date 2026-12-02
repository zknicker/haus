import { Button, Tooltip } from '@heroui/react';
import { BubbleChatIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { cn } from '../../lib/utils.ts';

export function DecisionActions({
    isReplying,
    isSelected,
    onAnswer,
    onReply,
    options,
}: {
    isReplying: boolean;
    isSelected: boolean;
    onAnswer: (answer: string) => void;
    onReply: () => void;
    options: readonly string[];
}) {
    return (
        <div className="flex items-start gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                {options.map((option, index) => (
                    <Button
                        key={option}
                        onPress={() => onAnswer(option)}
                        size="sm"
                        variant={index === 0 ? 'secondary' : 'tertiary'}
                    >
                        {option}
                    </Button>
                ))}
            </div>
            <div
                className={cn(
                    'ms-auto flex shrink-0 items-center transition-opacity duration-150 group-focus-within/decision:opacity-100 group-hover/decision:opacity-100 motion-reduce:transition-none',
                    isSelected || isReplying ? 'opacity-100' : 'opacity-0'
                )}
            >
                <Tooltip>
                    <Button
                        aria-label="Reply"
                        isIconOnly
                        onPress={onReply}
                        size="sm"
                        variant="ghost"
                    >
                        <Icon
                            aria-hidden="true"
                            className="text-muted"
                            icon={BubbleChatIcon}
                            size={16}
                        />
                    </Button>
                    <Tooltip.Content>Reply</Tooltip.Content>
                </Tooltip>
            </div>
        </div>
    );
}
