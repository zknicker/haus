import * as React from 'react';
import { serverRouteModules } from '../../../routes/app/server-route-modules.ts';
import type { ChatView } from './chat-view.tsx';

export interface ChatViewModule {
    ChatView: typeof ChatView;
}

let loaded: ChatViewModule | undefined;
let pending: Promise<ChatViewModule> | undefined;

export function registerChatViewModule(module: ChatViewModule) {
    loaded = module;
}

export function useChatViewModule(): ChatViewModule {
    if (loaded) {
        return loaded;
    }
    pending ??= serverRouteModules.chat().then(
        (module) => {
            loaded = module;
            return module;
        },
        (error: unknown) => {
            pending = undefined;
            throw error;
        }
    );
    return React.use(pending);
}
