import * as React from 'react';

type AgentProfileContent = typeof import('./agent-profile-content.tsx');

let loaded: AgentProfileContent | undefined;

export function loadAgentProfileContent(): Promise<AgentProfileContent> {
    return import('./agent-profile-content.tsx').then((module) => {
        loaded = module;
        return module;
    });
}

export function readLoadedAgentProfileContent(): AgentProfileContent | undefined {
    return loaded;
}

export function useLoadedAgentProfileContent(): AgentProfileContent | undefined {
    const [content] = React.useState(readLoadedAgentProfileContent);
    return content;
}
