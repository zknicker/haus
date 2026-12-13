import * as React from 'react';

type AgentProfileContent = typeof import('./agent-profile-content.tsx');

let loaded: AgentProfileContent | undefined;

export function loadAgentProfileContent() {
    return import('./agent-profile-content.tsx').then((module) => {
        loaded = module;
        return module;
    });
}

export function readLoadedAgentProfileContent() {
    return loaded;
}

export function useLoadedAgentProfileContent() {
    const [content] = React.useState(readLoadedAgentProfileContent);
    return content;
}
