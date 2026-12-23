import type { AgentRuntimeSaveBrowserSettings } from '@haus/api';
import { browserSaveInput, useBrowserSave } from '../../hooks/servers/use-browser-save.ts';
import {
    type BrowserTarget,
    useBrowserSettings,
} from '../../hooks/servers/use-browser-settings.ts';
import { withSavingToast } from '../../lib/saving-toast.ts';
import { BrowserSettingsCard } from '../settings/browser/browser-settings-card.tsx';

export function useBrowserCapability(target: BrowserTarget) {
    const settings = useBrowserSettings(target);
    const save = useBrowserSave(target);
    return {
        error: settings.error?.message ?? save.error?.message ?? null,
        isLoading: settings.isPending,
        isRefreshing: settings.isFetching,
        isSaving: save.isPending,
        onRefresh: () => {
            void settings.refetch();
        },
        onSave: (input: AgentRuntimeSaveBrowserSettings) =>
            withSavingToast(() => save.mutateAsync(browserSaveInput(target, input))).catch(
                () => undefined
            ),
        settings: settings.data ?? null,
    };
}

export function BrowserCapabilityRow({ computerId, serverId }: BrowserTarget) {
    const browser = useBrowserCapability({ computerId, serverId });
    return <BrowserSettingsCard {...browser} />;
}
