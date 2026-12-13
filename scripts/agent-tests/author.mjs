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

    return { mint };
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
