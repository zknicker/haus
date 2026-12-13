import { expect, test } from 'bun:test';
import { runAgentCliProcess, withAgentServer } from '../agent-cli.test-support.ts';

test('the bare claim group claims when its first argument is a flag', async () => {
    await withAgentServer(claimResponse, async (env, requests) => {
        const result = await runAgentCliProcess(
            ['claim', '--target', '#general', '--number', '7'],
            env
        );
        expect(result.exitCode).toBe(0);
        expect(requests.map((request) => request.path)).toEqual(['/api/agent/claims/claim']);
        expect(requests.map((request) => JSON.parse(request.body))).toEqual([
            { numbers: [7], target: '#general' },
        ]);
    });
});

test('release is the inverse verb and the old unclaim verb is unknown', async () => {
    await withAgentServer(claimResponse, async (env, requests) => {
        const released = await runAgentCliProcess(
            ['claim', 'release', '--target', '#general', '--number', '7'],
            env
        );
        expect(released.exitCode).toBe(0);
        expect(requests.map((request) => request.path)).toEqual(['/api/agent/claims/release']);
        const unclaim = await runAgentCliProcess(['claim', 'unclaim'], env);
        expect(unclaim.exitCode).toBe(2);
        expect(unclaim.stderr).toContain("Unknown claim command 'unclaim'.");
        const repeated = await runAgentCliProcess(['claim', 'claim'], env);
        expect(repeated.exitCode).toBe(2);
    });
});

function claimResponse(path: string) {
    return Response.json(
        path.endsWith('/claim')
            ? {
                  results: [
                      {
                          claim: claimRow(),
                          claimConflict: null,
                          number: 7,
                          outcome: 'claimed',
                          reason: null,
                      },
                  ],
              }
            : { claim: claimRow() }
    );
}

function claimRow() {
    return {
        assignee: null,
        message: {
            attachments: [],
            author: { id: 'usr_wren', kind: 'user', label: 'wren', metadata: {} },
            body_kind: 'text',
            chat_id: 'cht_general',
            content: 'Audit the Server export',
            created_at: '2026-07-26T20:00:00.000Z',
            deleted_at: null,
            delivery_id: null,
            id: 'msg_1a2b3c4d00000000',
            metadata: {},
            nonce: 'claim-dispatch-test',
            role: 'user',
            sender: { description: null, handle: 'wren', type: 'human' },
            sequence: 1,
        },
        number: 7,
        status: 'todo',
        target: '#general',
        version: 3,
    };
}
