import { fileURLToPath } from 'node:url';

export function serverStateFile(runId = process.env.HAUS_E2E_RUN_ID ?? 'default') {
    return fileURLToPath(new URL(`../../../../.context/e2e/${runId}-server.json`, import.meta.url));
}

export interface ServerState {
    databaseUrl: string;
    generation: number;
    harnessPid: number;
    serverPid: number;
}
