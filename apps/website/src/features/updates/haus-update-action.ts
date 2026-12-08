import type { HausUpdateView } from './haus-update-model.ts';

export type HausUpdateAction = NonNullable<HausUpdateView['primaryAction']>;

export function performHausUpdateAction(
    action: HausUpdateAction,
    handlers: { reload: () => void; restartApp: () => void; run: () => void }
) {
    switch (action.kind) {
        case 'reload':
            handlers.reload();
            return;
        case 'restart':
            handlers.restartApp();
            return;
        case 'retry':
        case 'start':
            handlers.run();
            return;
    }
}
