export interface AgentResetCommand {
    agentId: string;
    kind: 'full' | 'session';
    sessionGeneration: number;
    type: 'agent-reset';
}

export interface ServerDeleteCommand {
    type: 'server-delete';
}
