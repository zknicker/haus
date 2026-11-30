import { Button, FieldError, Input, Label, TextField } from '@heroui/react';
import { useLocalComputerId } from '../../hooks/repos/use-local-computer-id.ts';
import { canPickRepoFolder, pickRepoFolder } from '../../lib/desktop-repo-folder.ts';
import { SettingsFact, SettingsRowError } from '../settings/layout/settings-text.tsx';

export function useFolderPicking(serverId: string, computerId: string) {
    return useLocalComputerId(serverId) === computerId && canPickRepoFolder();
}

export function FolderPathField({
    error,
    isDisabled,
    label,
    onChange,
    path,
    picks,
}: {
    error: string | null;
    isDisabled?: boolean;
    label: string;
    onChange: (path: string) => void;
    path: string;
    picks: boolean;
}) {
    if (!picks) {
        return (
            <TextField
                autoFocus
                fullWidth
                isDisabled={isDisabled}
                isInvalid={error !== null}
                onChange={onChange}
                value={path}
                variant="secondary"
            >
                <Label>{label}</Label>
                <Input autoComplete="off" placeholder="/Users/you/code" />
                <FieldError>{error}</FieldError>
            </TextField>
        );
    }
    return (
        <div className="flex flex-col gap-1">
            <Label>{label}</Label>
            <div className="flex min-w-0 items-center gap-3">
                <Button
                    autoFocus
                    isDisabled={isDisabled}
                    onPress={async () => {
                        const picked = await pickRepoFolder();
                        if (picked.status === 'picked') {
                            onChange(picked.path);
                        }
                    }}
                    size="sm"
                    variant="secondary"
                >
                    Choose folder…
                </Button>
                <SettingsFact className="min-w-0 truncate font-mono" title={path}>
                    {path || 'No folder chosen'}
                </SettingsFact>
            </div>
            <SettingsRowError>{error}</SettingsRowError>
        </div>
    );
}
