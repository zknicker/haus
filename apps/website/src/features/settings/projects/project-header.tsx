import type { Chat, Project } from '@haus/api';
import { Chip } from '@heroui/react';
import { useChannelUpdate } from '../../../hooks/servers/use-channel-update.ts';
import type { ChannelAppearance } from '../../chats/channel-appearance-fields.tsx';
import { ChannelAppearancePicker } from '../../chats/channel-appearance-picker.tsx';
import { RecordHeader } from '../layout/record-header.tsx';
import { SettingsRowError } from '../layout/settings-text.tsx';
import { appearanceChange } from './appearance-change.ts';

export function ProjectHeader({ chat, project }: { chat: Chat; project: Project }) {
    const { error, update } = useChannelUpdate(chat);
    const appearance = { color: chat.color, icon: chat.icon };
    const pick = (next: ChannelAppearance) => {
        const change = appearanceChange(appearance, next);
        if (Object.keys(change).length > 0) {
            update(change).catch(() => undefined);
        }
    };

    return (
        <RecordHeader
            icon={
                <ChannelAppearancePicker
                    appearance={appearance}
                    isDisabled={Boolean(chat.archivedAt)}
                    onChange={pick}
                    size="header"
                />
            }
            meta={
                chat.archivedAt ? (
                    <Chip color="warning" size="sm" variant="soft">
                        <Chip.Label>Archived</Chip.Label>
                    </Chip>
                ) : null
            }
            title={`#${project.name}`}
        >
            <SettingsRowError>{error?.message}</SettingsRowError>
        </RecordHeader>
    );
}
