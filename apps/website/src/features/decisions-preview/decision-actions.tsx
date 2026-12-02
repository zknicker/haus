import { Button, Tooltip } from '@heroui/react';
import { BubbleChatIcon, Notification02Icon } from '@hugeicons-pro/core-stroke-rounded';
import type { IconSvgElement } from '@hugeicons/react';
import { Icon } from '../../components/ui/icon.tsx';
import { cn } from '../../lib/utils.ts';
import { SkipButton } from './skip-reason.tsx';

export function DecisionActions({
    isReplying,
    isSelected,
    isSkipping,
    onAnswer,
    onReply,
    onSkip,
    onSkippingChange,
    onSnooze,
    options,
}: {
    isReplying: boolean;
    isSelected: boolean;
    isSkipping?: boolean;
    onAnswer: (answer: string) => void;
    onReply: () => void;
    onSkip: (reason: string) => void;
    onSkippingChange?: (open: boolean) => void;
    onSnooze?: () => void;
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
                    isSelected || isReplying || isSkipping ? 'opacity-100' : 'opacity-0'
                )}
            >
                <QuietAction icon={BubbleChatIcon} label="Reply" onPress={onReply} />
                {onSnooze ? (
                    <QuietAction
                        icon={Notification02Icon}
                        label="Remind me tomorrow"
                        onPress={onSnooze}
                    />
                ) : null}
                <SkipButton isOpen={isSkipping} onOpenChange={onSkippingChange} onSkip={onSkip} />
            </div>
        </div>
    );
}

function QuietAction({
    icon,
    label,
    onPress,
}: {
    icon: IconSvgElement;
    label: string;
    onPress: () => void;
}) {
    return (
        <Tooltip>
            <Button aria-label={label} isIconOnly onPress={onPress} size="sm" variant="ghost">
                <Icon aria-hidden="true" className="text-muted" icon={icon} size={16} />
            </Button>
            <Tooltip.Content>{label}</Tooltip.Content>
        </Tooltip>
    );
}
