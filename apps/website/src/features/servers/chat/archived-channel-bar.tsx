import type { Chat } from '@haus/api';
import { Button, toast } from '@heroui/react';
import { useChannelArchived } from '../../../hooks/servers/use-channel-lifecycle.ts';

export function ArchivedChannelBar({ canManage, chat }: { canManage: boolean; chat: Chat }) {
    const { setArchived } = useChannelArchived();
    const restore = async () => {
        const outcome = await setArchived(chat, false);
        if (outcome.saved) {
            toast.success('Project restored');
        } else if (outcome.error) {
            toast.danger('Restore failed', { description: outcome.error.message });
        }
    };

    return (
        <div className="text-muted mx-auto flex w-full items-center justify-between gap-4 px-9 pb-4 text-sm">
            <p>This project is archived. Its history is read-only.</p>
            {canManage ? (
                <Button onPress={restore} size="sm" variant="outline">
                    Restore
                </Button>
            ) : null}
        </div>
    );
}
