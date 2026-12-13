import { ItemCard, PressableFeedback } from '@heroui-pro/react';
import { Chip } from '@heroui/react';
import {
    AutomationKeycapFace,
    type AutomationKeycapMark,
} from '../../chats/automation/automation-keycap.tsx';

export function AutomationRow({
    mark,
    onPress,
    status,
    summary,
    title,
}: {
    mark: AutomationKeycapMark;
    onPress?: () => void;
    status?: string | null;
    summary: string;
    title: string;
}) {
    const body = (
        <>
            <ItemCard.Icon aria-hidden="true" className="automation-mark">
                <AutomationKeycapFace mark={mark} size={automationRowKeySize} />
            </ItemCard.Icon>
            <ItemCard.Content>
                <ItemCard.Title className="truncate">{title}</ItemCard.Title>
                <ItemCard.Description className="max-w-full tabular-nums">
                    {summary}
                </ItemCard.Description>
            </ItemCard.Content>
            {status ? (
                <ItemCard.Action>
                    <Chip size="sm" variant="soft">
                        <Chip.Label>{status}</Chip.Label>
                    </Chip>
                </ItemCard.Action>
            ) : null}
        </>
    );

    if (!onPress) {
        return <ItemCard>{body}</ItemCard>;
    }

    return (
        <ItemCard<'button'>
            className="focus-visible:ring-focus relative w-full cursor-(--cursor-interactive) overflow-hidden text-left outline-none focus-visible:ring-2"
            onClick={onPress}
            render={(props) => <button type="button" {...props} />}
        >
            <PressableFeedback.Highlight />
            {body}
        </ItemCard>
    );
}

const automationRowKeySize = 34;
