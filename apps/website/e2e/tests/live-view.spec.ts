import { liveCommandSchema, type LiveEvent, type LiveInput } from '@haus/api';
import { sendBootstrap, socketMessage, socketOpen } from '../support/computer-socket.ts';
import { createHomedAgent } from '../support/project.ts';
import { attachComputer, captainRow, createTestServer, runPsql } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

test('A browser handoff opens read-only beside chat and stays reachable in a narrow chat', async ({
    page,
}) => {
    const { client, server, session } = await createTestServer(page, {
        displayName: 'Live view',
        slug: 'live-view',
    });
    const credential = 'computer-live-view-credential-1234';
    const { computerId } = await attachComputer(client, { credential, slug: server.slug });
    const computer = new WebSocket(
        `ws://127.0.0.1:${process.env.HAUS_SERVER_PORT}/computer/attachment`
    );
    await socketOpen(computer);
    try {
        const accepted = socketMessage(computer);
        sendBootstrap(computer, credential, 'complete');
        expect(await accepted).toMatchObject({ type: 'bootstrap-accepted', mode: 'ordinary' });
        const inventory = {
            name: 'Studio',
            runtimes: [
                { id: 'codex', label: 'Codex', models: [{ id: 'gpt-5.6-sol', label: 'Sol' }] },
            ],
        };
        runPsql(
            session.databaseUrl,
            `update computers set reported_inventory = '${JSON.stringify(inventory)}'::jsonb where id = '${computerId}'`
        );
        const { agent } = await createHomedAgent(client, {
            serverId: server.id,
            computerId,
            displayName: 'Tiny',
            handle: 'tiny',
            runtimeId: 'codex',
            modelId: 'gpt-5.6-sol',
        });
        await page.reload();
        await captainRow(page, 'Tiny').click();
        const data = await page.evaluate(() => {
            const canvas = document.createElement('canvas');
            canvas.width = 800;
            canvas.height = 500;
            return canvas.toDataURL('image/jpeg').split(',')[1] ?? '';
        });
        const inputs = serveScreen(computer, data);
        const activity = {
            type: 'live-activity',
            agentId: agent.id,
            invocationId: 'inv_liveview00000000',
            surface: 'browser',
        };
        computer.send(JSON.stringify({ ...activity, phase: 'request' }));
        const button = (name: string) => page.getByRole('button', { name, exact: true });
        await expect(button('Take over')).toBeEnabled();
        await expect(page.getByText('https://example.com', { exact: true })).toBeVisible();
        await page.getByLabel('Live screen', { exact: true }).click();
        expect(inputs).toHaveLength(0);
        await button('Expand').click();
        await button('Take over').click();
        await page.getByLabel(/Control the remote screen/).click();
        await page.keyboard.type('hi');
        await expect
            .poll(() => inputs.filter((event) => event.kind === 'key' && event.down).length)
            .toBe(2);
        expect(inputs).toContainEqual(
            expect.objectContaining({ kind: 'pointer', phase: 'down', x: expect.closeTo(0.5, 2) })
        );
        await button('Give back to Agent').click();
        await button('Show in panel').click();
        await button('Close live view').click();
        await page.setViewportSize({ width: 390, height: 840 });
        computer.send(JSON.stringify({ ...activity, phase: 'idle' }));
        await expect(button('Open Live')).toHaveCount(0);
        computer.send(JSON.stringify({ ...activity, phase: 'request' }));
        await button('Open Live').click();
        await button('Take over').click();
        await expect(page.getByLabel(/Control the remote screen/)).toBeFocused();
        await page.keyboard.press('Shift+Escape');
        await expect(button('Take over')).toBeEnabled();
        computer.close();
        await expect(page.getByLabel('Live screen', { exact: true })).toHaveCount(0);
    } finally {
        computer.close();
    }
});

function serveScreen(computer: WebSocket, data: string) {
    const inputs: LiveInput[] = [];
    computer.addEventListener('message', (message) => {
        const result = liveCommandSchema.safeParse(JSON.parse(String(message.data)));
        if (!result.success) {
            return;
        }
        const { id, action } = result.data;
        const send = (event: LiveEvent) =>
            computer.send(JSON.stringify({ type: 'live-result', id, event }));
        if (action.kind === 'open') {
            send({
                kind: 'frame',
                format: 'jpeg',
                width: 800,
                height: 500,
                data,
                origin: 'https://example.com',
            });
        }
        if (action.kind === 'take' || action.kind === 'return') {
            send({ kind: 'control', active: action.kind === 'take' });
        }
        if (action.kind === 'input') {
            inputs.push(action.event);
        }
    });
    return inputs;
}
