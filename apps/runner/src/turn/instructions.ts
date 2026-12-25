import { createHash } from 'node:crypto';
import {
    formatMemoryBlock,
    memoryWarningCharacters,
    type planRulesDelivery,
    renderAgentInstructions,
    renderClaudeTaskNote,
    renderCodexTaskNote,
    renderSkillListing,
    renderTaskInstructions,
    runnerMachineFacts,
    runnerRuntimeVersions,
    type SkillListingEntry,
} from '@haus/agent-prompt';
import type { AgentStartCommand, RunnerSessionPolicy } from '@haus/api';
import type { HarnessId } from './runtime-driver.ts';
import type { AgentSessionRecord } from './session-file.ts';

export function composeInstructions(
    start: AgentStartCommand,
    skills: readonly SkillListingEntry[],
    harness: HarnessId,
    policy: RunnerSessionPolicy | null = null
) {
    const skillListing = renderSkillListing(skills);
    const task = policy?.kind === 'task' ? policy.task : null;
    const instructions = [
        task
            ? renderTask(start, harness, task).trimEnd()
            : renderCaptainInstructions(start, harness),
        skillListing,
    ]
        .filter(Boolean)
        .join('\n\n');
    return { instructions: `${instructions}\n`, skillListing };
}

function renderTask(
    start: AgentStartCommand,
    harness: HarnessId,
    task: NonNullable<RunnerSessionPolicy['task']>
) {
    switch (harness) {
        case 'claude-agent-sdk':
            return renderClaudeTaskNote(task);
        case 'codex-app-server':
            return renderCodexTaskNote(task);
        default:
            return renderTaskInstructions({
                ...runnerMachineFacts,
                task,
                agentId: start.agentId,
                runtimeVersion: runnerRuntimeVersions[harness],
            });
    }
}

function renderCaptainInstructions(start: AgentStartCommand, harness: HarnessId) {
    return renderAgentInstructions({
        machine: runnerMachineFacts.machine,
        workspacePath: runnerMachineFacts.workspacePath,
        runtimeVersion: runnerRuntimeVersions[harness],
        agentId: start.agentId,
        agentDisplayName: start.agentDisplayName,
        agentName: start.agentName,
        connectionChips: start.connectionChips,
        conversationStyle: start.agentConversationStyle ?? null,
        homeTimezone: start.homeTimezone ?? 'UTC',
        initialRole: start.agentDescription ?? null,
        signatureEmoji: start.agentSignatureEmoji,
    }).trimEnd();
}

export function planMemoryDelivery(input: {
    content: string | null;
    isResume: boolean;
    receipt: string | null;
}) {
    const priorReceipt = input.isResume ? input.receipt : null;
    const digest = input.content === null ? null : sha256(input.content);
    const block =
        input.content === null || digest === priorReceipt ? null : formatMemoryBlock(input.content);
    return { block, characters: input.content?.trimEnd().length ?? null, digest, priorReceipt };
}

export function composeTurnPrompt(input: {
    memoryBlock: string | null;
    rulesBlock: string | null;
    skillNotice: { readonly text: string } | null;
    turnContent: string;
}) {
    return [input.rulesBlock, input.memoryBlock, input.turnContent, input.skillNotice?.text]
        .filter(Boolean)
        .join('\n\n');
}

export function sessionAfterTurn(input: {
    memory: ReturnType<typeof planMemoryDelivery>;
    nativeSessionId: string;
    outcome: 'completed' | 'failed' | 'interrupted';
    rules: ReturnType<typeof planRulesDelivery>;
    session: AgentSessionRecord;
    turn: { bootstrapFingerprint: string; compacted: boolean };
}) {
    const { session } = input;
    const completed = input.outcome === 'completed';
    const memoryReceipt = input.turn.compacted
        ? null
        : completed
          ? input.memory.digest
          : input.memory.priorReceipt;
    const record: AgentSessionRecord = {
        ...session,
        bootstrapFingerprint: input.turn.bootstrapFingerprint,
        deliveredMemoryDigest: memoryReceipt,
        deliveredRuleDigests: input.turn.compacted
            ? {}
            : completed
              ? input.rules.digests
              : input.rules.priorReceipts,
        interruptedTurn: input.outcome === 'interrupted',
        memoryCharacters: input.memory.characters,
        nativeSessionId: input.nativeSessionId,
    };
    return record;
}

export function crossesMemoryWarning(
    memory: ReturnType<typeof planMemoryDelivery>,
    session: Pick<AgentSessionRecord, 'memoryCharacters'>
) {
    return (
        (session.memoryCharacters ?? 0) <= memoryWarningCharacters &&
        memory.characters !== null &&
        memory.characters > memoryWarningCharacters
    );
}

function sha256(text: string) {
    return createHash('sha256').update(text).digest('hex');
}
