import { type InvokeResult, invocationOutcomeNotices } from '@haus/api';
import { finishedRecord, type Ledger } from './ledger.ts';

export async function recoverLedger(ledger: Ledger) {
    const records = await ledger.list();
    const finishedAt = new Date().toISOString();
    await Promise.all(
        records.flatMap((record) =>
            record.state === 'accepted'
                ? [
                      ledger.write(
                          finishedRecord(
                              record,
                              {
                                  invocationId: record.invocationId,
                                  outcome: 'unknown',
                                  output: { kind: 'text', text: invocationOutcomeNotices.unknown },
                                  truncated: false,
                                  type: 'invoke-result',
                              },
                              finishedAt
                          )
                      ),
                  ]
                : []
        )
    );
    return new Map(records.map((record) => [record.invocationId, record.agentId]));
}

export async function resendUnconfirmed(ledger: Ledger, send: (result: InvokeResult) => boolean) {
    const records = await ledger.list();
    const unconfirmed = records
        .flatMap((record) =>
            record.state === 'finished' && record.confirmedAt === undefined ? [record] : []
        )
        .sort((a, b) => a.acceptedAt.localeCompare(b.acceptedAt));
    for (const record of unconfirmed) {
        if (!send(record.result)) {
            break;
        }
    }
    return await ledger.prune(Date.now(), records);
}
