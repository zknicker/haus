import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createDevStackStatePaths } from '../dev-stack-shared.mjs';

export function createAgentAuthor({ repositoryRoot = process.cwd(), serverId, serverUrl, stamp }) {
    let credentialHashPromise = null;
    const runnerTokens = new Map();

    function credentialHash() {
        credentialHashPromise ??= readComputerCredentialHash({ repositoryRoot, serverId });
        return credentialHashPromise;
    }

    async function mint(agentId, chatId) {
        const cacheKey = `${agentId}\0${chatId}`;
        const cached = runnerTokens.get(cacheKey);
        if (cached) {
            return cached;
        }
        const response = await fetch(`${serverUrl}/computer/runner/mint`, {
            body: JSON.stringify({
                agentId,
                chatId,
                credentialHash: await credentialHash(),
                runId: `run_agenttests_${stamp}`,
            }),
            headers: { 'content-type': 'application/json' },
            method: 'POST',
        });
        const payload = await response.json().catch(() => null);
        if (!(response.ok && payload?.runnerToken)) {
            throw new Error(
                `Could not mint a runner for Agent ${agentId} (${response.status}): ${JSON.stringify(payload)?.slice(0, 300)}`
            );
        }
        runnerTokens.set(cacheKey, payload.runnerToken);
        return payload.runnerToken;
    }

    async function authorAsAgent(
        agentId,
        target,
        content,
        { chatId, nonce, replyToMessageId } = {}
    ) {
        if (!chatId) {
            throw new Error(
                'authorAsAgent needs a chatId for the runner mint; pass { chatId } or register the chat with the kit first.'
            );
        }
        const token = await mint(agentId, chatId);
        const messageNonce = nonce ?? `agenttests_${stamp}_${crypto.randomUUID()}`;
        const holds = [];
        for (const body of agentSendAttempts({
            content,
            nonce: messageNonce,
            replyToMessageId,
            target,
        })) {
            const result = await send(token, body);
            if (result.state === 'sent') {
                return result;
            }
            holds.push(result);
        }
        throw new Error(
            `Agent ${agentId} could not author into ${target}: the Server held the send twice (${describeHolds(holds)}). The Agent has unseen context that a real turn would have to read first.`
        );
    }

    async function send(token, body) {
        const response = await fetch(`${serverUrl}/api/agent/messages/send`, {
            body: JSON.stringify(body),
            headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
            method: 'POST',
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) {
            throw new Error(
                `Agent message send to ${body.target} failed (${response.status}): ${JSON.stringify(payload)?.slice(0, 300)}`
            );
        }
        return payload ?? { state: 'unknown' };
    }

    return { authorAsAgent, credentialHash, mint };
}

export function agentSendAttempts({ content, nonce, replyToMessageId, target }) {
    return [
        {
            content,
            nonce,
            sendDraft: false,
            target,
            ...(replyToMessageId ? { replyToMessageId } : {}),
        },
        { nonce, sendDraft: true, target },
    ];
}

export async function readComputerCredentialHash({ repositoryRoot, serverId }) {
    const file = computerAttachmentPath({ repositoryRoot, serverId });
    let attachment;
    try {
        attachment = JSON.parse(await readFile(file, 'utf8'));
    } catch (cause) {
        throw new Error(
            `Could not read the dev Computer attachment at ${file}. Start the dev stack (bun run dev) so the Computer attaches to Server ${serverId}.`,
            { cause }
        );
    }
    if (typeof attachment?.credential !== 'string') {
        throw new Error(`The dev Computer attachment at ${file} has no credential.`);
    }
    return createHash('sha256').update(attachment.credential).digest('hex');
}

export function computerAttachmentPath({ repositoryRoot, serverId }) {
    const statePaths = createDevStackStatePaths({ baseEnvironment: process.env, repositoryRoot });
    return path.join(statePaths.computerDataRoot, 'servers', serverId, 'attachment.json');
}

export function agentWorkspacePath({ agentId, repositoryRoot, serverId }) {
    const statePaths = createDevStackStatePaths({ baseEnvironment: process.env, repositoryRoot });
    return path.join(
        statePaths.computerDataRoot,
        'servers',
        serverId,
        'agents',
        agentId,
        'workspace'
    );
}

function describeHolds(holds) {
    return holds
        .map(
            (hold) =>
                `newMessageCount=${hold.newMessageCount ?? '?'} reholdCount=${hold.reholdCount ?? '?'}`
        )
        .join('; ');
}
