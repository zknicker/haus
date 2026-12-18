import { expect, type Locator } from '@playwright/test';
import { openChannel } from '../support/server.ts';
import {
    chatMarkers,
    messageRow,
    novaChat,
    readChatMarkers,
    verifyNovaCaptures,
} from './chat-journeys.ts';
import { parity } from './journey.ts';
import { setupOwner } from './owner.ts';

type Fixture = Awaited<ReturnType<typeof setupOwner>>;

interface Target {
    id: string;
    label: string;
    query: string;
    target: string;
}

interface ReferenceReport {
    messageID: string;
    content: string;
    links: { label: string; target: string }[];
    projectOpened: boolean;
    captainPointer: boolean;
    captainKeyboard: boolean;
    captainPresentation: 'chat' | 'profile';
    reloaded: boolean;
}

parity('rich.references', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupOwner(run);
        const { captain, project } = await referenceTargets(fixture);
        const markers = chatMarkers();
        const draft = (prefix: string) => ({
            prefix,
            content: `${prefix} [@${captain.label}](${captain.target}) [#${project.label}](${project.target})`,
            captain,
            project,
        });
        const novaDraft = draft(markers.nova);
        const electronDraft = draft(markers.electron);

        const native = await novaChat<ReferenceReport>(run, 'references', markers, novaDraft);
        const [novaRow] = readChatMarkers(fixture, [novaDraft.content]);
        expect(novaRow).toMatchObject({
            id: native.messageID,
            authorId: fixture.owner,
            chatId: fixture.chatId,
            serverId: fixture.serverId,
        });
        expect(native).toEqual({
            messageID: novaRow?.id,
            content: novaDraft.content,
            links: [
                { label: `@${captain.label}`, target: captain.target },
                { label: `#${project.label}`, target: project.target },
            ],
            projectOpened: true,
            captainPointer: true,
            captainKeyboard: true,
            captainPresentation: 'profile',
            reloaded: true,
        });

        await page.reload();
        await openChannel(page, 'all');
        const editor = page.getByRole('textbox', { exact: true, name: 'Message all' });
        await editor.focus();
        await page.keyboard.insertText(`${electronDraft.prefix} ${captain.query}`);
        await expect(page.getByRole('option').filter({ hasText: captain.label })).toHaveAttribute(
            'aria-selected',
            'true'
        );
        await editor.press('Tab');
        await page.keyboard.insertText(project.query);
        await expect(
            page.getByRole('option', { exact: true, name: `${project.label} Channel` })
        ).toHaveAttribute('aria-selected', 'true');
        await editor.press('Tab');
        await editor.press('Enter');
        const read = () => readChatMarkers(fixture, [novaDraft.content, electronDraft.content]);
        await expect
            .poll(() => read().map(({ content }) => content))
            .toEqual([novaDraft.content, electronDraft.content]);
        const rows = read();
        const electronRow = rows[1];
        expect(electronRow).toMatchObject({ authorId: fixture.owner, chatId: fixture.chatId });

        await page.reload();
        await openChannel(page, 'all');
        const sent = messageRow(page, electronRow?.id ?? '');
        const captainChip = chipButton(sent, captain.label);
        const projectChip = chipButton(sent, project.label);
        await expect(captainChip).toBeVisible();
        await expect(projectChip).toBeVisible();
        await expect(chipButton(messageRow(page, native.messageID), captain.label)).toBeVisible();
        await projectChip.click();
        await expect(page).toHaveURL((url) =>
            url.hash.includes(`/chats/${encodeURIComponent(project.id)}`)
        );
        await openChannel(page, 'all');
        await expect(captainChip).toBeVisible();
        await captainChip.focus();
        await captainChip.press('Enter');
        await expect(page).toHaveURL((url) =>
            url.hash.endsWith(`/captain/${encodeURIComponent(captain.id)}`)
        );
        await expect(page.getByRole('complementary', { name: 'Captain panel' })).toBeVisible();
        expect(read()).toEqual(rows);
        await verifyNovaCaptures(app, run.output, ['nova-references-draft.png', 'nova.png']);
        return { chatId: fixture.chatId, rows, native, captain, project };
    })
);

async function referenceTargets(fixture: Fixture) {
    const { options } = await fixture.client.chat.mentionOptions.query({
        chatId: fixture.chatId,
        serverId: fixture.serverId,
    });
    const agents = await fixture.client.agent.list.query({ serverId: fixture.serverId });
    const blippy = agents.find((agent) => agent.handle === 'blippy');
    const captainOption = options.find(
        (option) => option.kind === 'agent' && option.id === `agent://${blippy?.id}`
    );
    const projectOption = options.find(
        (option) => option.kind === 'chat' && option.label === 'product'
    );
    if (!(blippy && captainOption && projectOption)) {
        throw new Error('The isolated Server must offer Blippy and #product as #all references.');
    }
    const projectId = projectOption.id.slice('chat://'.length);
    return {
        captain: {
            id: blippy.id,
            label: captainOption.label,
            query: `@${captainOption.label.slice(0, 4)}`,
            target: captainOption.id,
        } satisfies Target,
        project: {
            id: projectId,
            label: projectOption.label,
            query: `#${projectOption.label.slice(0, 4)}`,
            target: projectOption.id,
        } satisfies Target,
    };
}

function chipButton(row: Locator, label: string) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    return row.getByRole('button', { name: new RegExp(`^Open [@#]?${escaped}$`, 'iu') });
}
