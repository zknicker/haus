import type { CaptainFolder } from '@haus/api';
import * as React from 'react';
import { useCaptainFolderActions } from '../../hooks/members/use-captain-folders.ts';
import { CaptainFolderDialog, type CaptainFolderDialogState } from './captain-folder-dialog.tsx';
import type { CaptainFolderMenuValue } from './captain-folder-menu.tsx';
import type { CaptainFolderGroup } from './captain-groups.ts';

export function useCaptainFolderMenu(
    serverId: string,
    folders: readonly CaptainFolderGroup[],
    storedFolders: readonly CaptainFolder[] | null
) {
    const actions = useCaptainFolderActions(serverId);
    const [dialog, setDialog] = React.useState<CaptainFolderDialogState | null>(null);
    const folderIdByAgent = React.useMemo(
        () =>
            new Map(
                (storedFolders ?? []).flatMap((folder) =>
                    folder.agentIds.map((agentId) => [agentId, folder.id] as const)
                )
            ),
        [storedFolders]
    );
    const value = React.useMemo(
        () =>
            ({
                actions,
                folderIdByAgent,
                folders,
                openCreate: (agentId?: string) => setDialog({ agentId, kind: 'create' }),
                openRename: (folder: CaptainFolderGroup) =>
                    setDialog({ folderId: folder.id, kind: 'rename', name: folder.name }),
            }) satisfies CaptainFolderMenuValue,
        [actions, folderIdByAgent, folders]
    );
    const submit = (name: string) => {
        if (dialog?.kind === 'create') {
            actions.create(name, dialog.agentId);
        } else if (dialog?.kind === 'rename') {
            actions.rename(dialog.folderId, name);
        }
    };
    const dialogElement = dialog ? (
        <CaptainFolderDialog onClose={() => setDialog(null)} onSubmit={submit} state={dialog} />
    ) : null;
    return { dialog: dialogElement, value };
}
