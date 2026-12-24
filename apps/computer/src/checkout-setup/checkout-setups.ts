import { join } from 'node:path';
import { endProcessTree } from '../process-tree.ts';
import { withAgentCleanup } from '../repos/agent-use.ts';
import { type CheckoutSetup, setUpCheckout } from './checkout-setup.ts';
import { type PersonShell, thisPersonShell } from './person-shell.ts';
import type { SetupHost } from './setup-process.ts';
import { createSetupRecords } from './setup-records.ts';
import { createSetups } from './setups.ts';

export interface CheckoutSetupsInput {
    dataRoot: string;
    person?: PersonShell;
    refreshMs?: number;
    serverId: string;
    setupTimeoutMs?: number;
    stopGraceMs?: number;
}

const refreshMs = 20_000;
const setupTimeoutMs = 15 * 60_000;
const stopGraceMs = 5000;

export function createCheckoutSetups(input: CheckoutSetupsInput) {
    const records = createSetupRecords(join(input.dataRoot, 'servers', input.serverId));
    const live: SetupHost['live'] = { ends: new Set(), stopping: false };
    const host = {
        live,
        person: input.person ?? thisPersonShell(),
        records,
        refreshMs: input.refreshMs ?? refreshMs,
        setupTimeoutMs: input.setupTimeoutMs ?? setupTimeoutMs,
        stopGraceMs: input.stopGraceMs ?? stopGraceMs,
    };
    const setups = createSetups(host);
    const recovered = recoverLost().catch((cause: unknown) => {
        console.error(
            `Setups from before the restart were not all ended: ${cause instanceof Error ? cause.message : cause}`
        );
    });

    async function recoverLost() {
        const ended = await Promise.allSettled(
            (await records.left()).map(async ({ id, tree }) => {
                await endProcessTree({ known: tree, root: null }, host.stopGraceMs);
                await records.forget(id);
            })
        );
        const failures = ended.flatMap((end) => (end.status === 'rejected' ? [end.reason] : []));
        if (failures.length > 0) {
            throw new AggregateError(failures, failures.map(String).join('; '));
        }
    }

    return {
        close: async () => {
            live.stopping = true;
            await recovered;
            await setups.endAll();
            await Promise.all([...live.ends].map((end) => end()));
        },
        recovered,
        setUp: async (checkout: CheckoutSetup) => {
            await recovered;
            try {
                return await setUpCheckout(setups, checkout);
            } catch (cause) {
                return `Haus could not read or run the repo's setup: ${cause instanceof Error ? cause.message : cause}`;
            }
        },
        stopAgent: async (agentId: string, through?: number) => {
            await recovered;
            await withAgentCleanup(agentId, () => setups.endAgent(agentId, through));
        },
    };
}
export type CheckoutSetups = ReturnType<typeof createCheckoutSetups>;
