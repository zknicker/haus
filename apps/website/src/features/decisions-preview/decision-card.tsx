import { Button, Card, Dropdown, Kbd, Label, Link, Separator, Tooltip } from '@heroui/react';
import {
    ArrowUpRight01Icon,
    BubbleChatIcon,
    MoreHorizontalIcon,
    Notification02Icon,
    Tick02Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import type { IconSvgElement } from '@hugeicons/react';
import * as React from 'react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { cn } from '../../lib/utils.ts';
import { DecisionMedia } from './decision-media.tsx';
import { captainTint } from './decision-motion.ts';
import { DecisionReply } from './decision-reply.tsx';
import type { Decision } from './decisions.fixture.ts';
import { useDecisionCaptain } from './use-decision-captain.ts';

export function DecisionCard({
    decision,
    isSelected,
    onAnswer,
    onSkip,
    onSnooze,
    threadHref,
}: {
    decision: Decision;
    isSelected: boolean;
    onAnswer: (answer: string) => void;
    onSkip: () => void;
    onSnooze: () => void;
    threadHref: string;
}) {
    const captain = useDecisionCaptain(decision.captain);
    const [replying, setReplying] = React.useState(false);
    const [recommended, ...others] = decision.options;
    return (
        <Card aria-current={isSelected ? 'true' : undefined} aria-label={decision.question}>
            <Card.Header
                className={cn(
                    'flex-row items-center gap-2.5 rounded-xl px-3 py-2.5',
                    captainTint(decision.captain)
                )}
            >
                <EntityAvatar name={captain.name} size={20} src={captain.avatarUrl} />
                <Card.Title className="text-base font-medium">{decision.question}</Card.Title>
            </Card.Header>
            <Card.Content className="gap-3">
                <div className="text-muted flex items-center justify-between gap-3 px-1 text-sm">
                    <span className="truncate">
                        {decision.crewTask
                            ? `${captain.name}'s crew · ${decision.crewTask}`
                            : captain.name}{' '}
                        · {decision.age}
                    </span>
                    <Link className="text-muted shrink-0 text-sm" href={threadHref}>
                        Thread
                        <Icon aria-hidden="true" icon={ArrowUpRight01Icon} size={14} />
                    </Link>
                </div>
                <Separator />
                <p className="text-foreground px-1 text-sm" data-selectable-text="">
                    {decision.evidence}
                </p>
                {decision.media ? (
                    <div className="px-1">
                        <DecisionMedia media={decision.media} />
                    </div>
                ) : null}
            </Card.Content>
            <Card.Footer className="flex-col items-stretch gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                    {recommended ? (
                        <Button onPress={() => onAnswer(recommended)} size="sm" variant="secondary">
                            {recommended}
                        </Button>
                    ) : null}
                    {others.length > 0 ? (
                        <OtherOptions onAnswer={onAnswer} options={others} />
                    ) : null}
                    <CardIconButton
                        icon={BubbleChatIcon}
                        label="Reply"
                        onPress={() => setReplying((open) => !open)}
                    />
                    <CardIconButton
                        icon={Notification02Icon}
                        label="Remind me tomorrow"
                        onPress={onSnooze}
                    />
                    <CardIconButton
                        icon={Tick02Icon}
                        label="Skip, this didn't need me"
                        onPress={onSkip}
                    />
                </div>
                {replying ? (
                    <DecisionReply
                        autoFocus
                        onSend={onAnswer}
                        placeholder={`Reply to ${captain.name}…`}
                    />
                ) : null}
            </Card.Footer>
        </Card>
    );
}

function OtherOptions({
    onAnswer,
    options,
}: {
    onAnswer: (answer: string) => void;
    options: readonly string[];
}) {
    return (
        <Dropdown>
            <Tooltip>
                <Button aria-label="Other options" isIconOnly size="sm" variant="ghost">
                    <Icon
                        aria-hidden="true"
                        className="text-muted"
                        icon={MoreHorizontalIcon}
                        size={16}
                    />
                </Button>
                <Tooltip.Content>Other options</Tooltip.Content>
            </Tooltip>
            <Dropdown.Popover placement="bottom start">
                <Dropdown.Menu aria-label="Other options" onAction={(key) => onAnswer(String(key))}>
                    {options.map((option, index) => (
                        <Dropdown.Item id={option} key={option} textValue={option}>
                            <Label>{option}</Label>
                            <Kbd className="ms-auto">{index + 2}</Kbd>
                        </Dropdown.Item>
                    ))}
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}

function CardIconButton({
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
