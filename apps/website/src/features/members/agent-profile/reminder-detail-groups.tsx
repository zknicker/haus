import type { Reminder } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Separator } from '@heroui/react';
import { Link } from 'react-router-dom';
import { useRelativeNow } from '../../../components/time/relative-time.tsx';
import { useViewerTimeZone } from '../../../hooks/members/use-viewer-time-zone.ts';
import { useChats } from '../../../hooks/servers/use-chats.ts';
import { formatByteSize } from '../../../lib/format.ts';
import { chatPlace } from '../../servers/chat/chat-place.ts';
import { serverChatRoute } from '../../servers/server-routes.ts';
import { formatReminderTime, reminderWakeRulesLabel } from './agent-reminder-model.ts';
import { AutomationFactRow } from './automation-fact-row.tsx';
import { formatReminderScheduleDetail, reminderKind } from './reminder-schedule-presentation.ts';

export function ReminderScheduleGroup({
    reminder,
    serverId,
}: {
    reminder: Reminder;
    serverId: string;
}) {
    const now = useRelativeNow();
    const viewerZone = useViewerTimeZone(serverId);
    const schedule = formatReminderScheduleDetail(reminder, { now, viewerZone });

    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>Schedule</ItemCardGroup.Title>
            </ItemCardGroup.Header>
            <ItemCardGroup className="overflow-hidden">
                <AutomationFactRow title={reminderKind(reminder) === 'once' ? 'Runs' : 'Next run'}>
                    {schedule.nextRun}
                </AutomationFactRow>
                <Separator />
                <AutomationFactRow title="Repeats">{schedule.repeats}</AutomationFactRow>
                <Separator />
                <AutomationFactRow title="Timezone">{schedule.timezone}</AutomationFactRow>
            </ItemCardGroup>
        </ItemCardGroup>
    );
}

export function ReminderInstructionsGroup({ text }: { text: string }) {
    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>Instructions</ItemCardGroup.Title>
            </ItemCardGroup.Header>
            <ItemCardGroup className="overflow-hidden">
                <ItemCard>
                    <ItemCard.Content>
                        <ItemCard.Description
                            className="max-w-full break-words whitespace-pre-wrap"
                            data-selectable-text=""
                        >
                            {text}
                        </ItemCard.Description>
                    </ItemCard.Content>
                </ItemCard>
            </ItemCardGroup>
        </ItemCardGroup>
    );
}

export function ReminderContextGroup({
    reminder,
    serverId,
    serverSlug,
}: {
    reminder: Reminder;
    serverId: string;
    serverSlug: string;
}) {
    const chats = useChats(serverId);
    const viewerZone = useViewerTimeZone(serverId);
    const chat = chats.data?.find((candidate) => candidate.id === reminder.anchorChatId);

    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>Context</ItemCardGroup.Title>
            </ItemCardGroup.Header>
            <ItemCardGroup className="overflow-hidden">
                <AutomationFactRow title="Set in">
                    <Link
                        className="text-accent font-medium"
                        to={serverChatRoute(serverSlug, reminder.anchorChatId)}
                    >
                        {chat ? chatPlace(chat) : chats.data ? 'Open chat' : ' '}
                    </Link>
                </AutomationFactRow>
                <Separator />
                <AutomationFactRow title="Created">
                    {formatReminderTime(reminder.createdAt, viewerZone)}
                </AutomationFactRow>
                {reminder.hasScript ? (
                    <>
                        <Separator />
                        <AutomationFactRow title="Script">
                            {`Attached · ${formatByteSize(reminder.scriptBytes)}`}
                        </AutomationFactRow>
                        <Separator />
                        <AutomationFactRow title="Wake rules">
                            {reminderWakeRulesLabel(reminder) ?? 'Any output wakes'}
                        </AutomationFactRow>
                    </>
                ) : null}
            </ItemCardGroup>
        </ItemCardGroup>
    );
}
