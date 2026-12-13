import { afterAll, beforeAll } from 'bun:test';
import { createHash } from 'node:crypto';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';

interface SuiteState {
    harness: HausServerHarness;
}

export const suiteState: SuiteState = {} as SuiteState;

export const userId = 'usr_bootstrap0000000';

export const serverId = 'srv_bootstrap0000000';

export const computerId = 'cmp_bootstrap0000000';

export const oldComputerId = 'cmp_oldbootstrap0000';

export const usageComputerId = 'cmp_usagebootstrap00';

export const idleComputerId = 'cmp_idlebootstrap000';

export const credential = 'computer-bootstrap-credential-00000000';

export const oldCredential = 'old-computer-bootstrap-credential-000';

export const usageCredential = 'usage-computer-bootstrap-credential-0';

export const idleCredential = 'idle-computer-bootstrap-credential-00';

export function digest(value: string) {
    return createHash('sha256').update(value).digest('hex');
}

export function computerSocketUrl() {
    const url = new URL('/computer/attachment', suiteState.harness.url);
    url.protocol = 'ws:';
    return url;
}

export function opened(socket: WebSocket) {
    return new Promise<void>((resolve, reject) => {
        socket.addEventListener('open', () => resolve(), { once: true });
        socket.addEventListener('error', () => reject(new Error('socket failed')), {
            once: true,
        });
    });
}

export function message(socket: WebSocket) {
    return new Promise<unknown>((resolve) => {
        socket.addEventListener('message', (event) => resolve(JSON.parse(String(event.data))), {
            once: true,
        });
    });
}

export function closed(socket: WebSocket) {
    return new Promise<number>((resolve) => {
        socket.addEventListener('close', (event) => resolve(event.code), { once: true });
    });
}

export function registerSuiteLifecycle() {
    beforeAll(async () => {
        suiteState.harness = await startHausServerHarness();
        await suiteState.harness.sql`
        insert into users (id, auth_subject)
        values (${userId}, 'cf_bootstrap_user')
    `;
        await suiteState.harness.sql`
        insert into servers (id, slug, display_name)
        values (${serverId}, 'bootstrap-test', 'Bootstrap Test')
    `;
        await suiteState.harness.sql`
        insert into server_memberships (id, server_id, user_id, role)
        values ('mem_bootstrap0000000', ${serverId}, ${userId}, 'owner')
    `;
        await suiteState.harness.sql`
        insert into computers (id, server_id, attached_by_user_id, credential_hash)
        values
            (${computerId}, ${serverId}, ${userId}, ${digest(credential)}),
            (${oldComputerId}, ${serverId}, ${userId}, ${digest(oldCredential)}),
            (${usageComputerId}, ${serverId}, ${userId}, ${digest(usageCredential)}),
            (${idleComputerId}, ${serverId}, ${userId}, ${digest(idleCredential)})
    `;
    });

    afterAll(async () => {
        await suiteState.harness?.close();
    });
}
