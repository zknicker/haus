import type { McpPreset } from '@haus/api';
import type { HausDatabase } from '../postgres/connection.ts';

export interface AgentWake {
    agentId: string;
    serverId: string;
}

export interface BuiltInConnection {
    connectionDeleted?: (
        tx: HausDatabase,
        input: { connectionId: string; now: Date; serverId: string }
    ) => Promise<AgentWake[]>;
    preset: McpPreset;
}
