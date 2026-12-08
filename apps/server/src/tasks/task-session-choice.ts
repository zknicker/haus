import {
    agentReasoningEffortLabels,
    type ComputerRuntime,
    modelReasoningEfforts,
    type TaskReasoningEffort,
} from '@haus/api';
import { and, eq } from 'drizzle-orm';
import { resolveInvocationTarget } from '../agent-invocations/invocation-target.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { computersTable, projectsTable } from '../postgres/schema.ts';
import type { AgentModelCatalog } from '../server-agents/agent-model-catalog.ts';
import { TaskInvariantError } from './task-errors.ts';

type Reader = Pick<HausDatabase, 'select'>;

export interface TaskSessionChoice {
    computerId: string;
    modelId: string;
    reasoningEffort?: TaskReasoningEffort;
    runtimeId: string;
}

export interface CrewDefaults {
    crewComputerId: string | null;
    crewModel: string | null;
    desiredModelId: string | null;
    desiredRuntimeId: string | null;
}

export async function chooseTaskSession(
    db: Reader,
    catalog: AgentModelCatalog,
    input: {
        captain: CrewDefaults | null;
        machine?: { computerId: string } | { name: string };
        model?: string;
        projectId: string;
        reasoningEffort?: TaskReasoningEffort;
        serverId: string;
    }
) {
    const computerId = await chooseMachine(db, input);
    const modelId = input.model ?? input.captain?.crewModel ?? input.captain?.desiredModelId;
    if (!modelId) {
        throw new TaskInvariantError('Name the model the Task runs.');
    }
    const offered = offeredModel(catalog, modelId);
    if (input.reasoningEffort !== undefined) {
        requireSupportedEffort(offered?.model ?? null, modelId, input.reasoningEffort);
    }
    const choice: TaskSessionChoice = {
        computerId,
        modelId,
        ...(input.reasoningEffort === undefined ? {} : { reasoningEffort: input.reasoningEffort }),
        runtimeId: offered?.runtimeId ?? chooseCaptainRuntime(modelId, input.captain),
    };
    return choice;
}

async function chooseMachine(
    db: Reader,
    input: {
        captain: CrewDefaults | null;
        machine?: { computerId: string } | { name: string };
        projectId: string;
        serverId: string;
    }
) {
    if (input.machine && 'name' in input.machine) {
        const target = await resolveInvocationTarget(db, {
            home: null,
            requested: input.machine.name,
            serverId: input.serverId,
        });
        if (target.kind === 'not-found' || target.computerId === null) {
            throw new TaskInvariantError(
                `No Machine on this Server is named "${input.machine.name}". Run \`haus computer list\` for their names.`
            );
        }
        return target.computerId;
    }
    const picked =
        input.machine?.computerId ??
        input.captain?.crewComputerId ??
        (await readProjectMachine(db, input));
    if (!picked) {
        throw new TaskInvariantError(
            'This Project has no default Machine, so name the Machine the Task runs on.'
        );
    }
    const [computer] = await db
        .select({ id: computersTable.id })
        .from(computersTable)
        .where(and(eq(computersTable.serverId, input.serverId), eq(computersTable.id, picked)))
        .limit(1);
    if (!computer) {
        throw new TaskInvariantError('That Machine is not attached to this Server.');
    }
    return computer.id;
}

async function readProjectMachine(db: Reader, input: { projectId: string; serverId: string }) {
    const [project] = await db
        .select({ computerId: projectsTable.defaultTaskComputerId })
        .from(projectsTable)
        .where(
            and(
                eq(projectsTable.serverId, input.serverId),
                eq(projectsTable.chatId, input.projectId)
            )
        )
        .limit(1);
    return project?.computerId ?? null;
}

function offeredModel(catalog: AgentModelCatalog, modelId: string) {
    const runtimes = catalog.kind === 'runner' ? (catalog.runtimes() ?? []) : [];
    for (const runtime of runtimes) {
        const model = runtime.models.find((candidate) => candidate.id === modelId);
        if (model) {
            return { model, runtimeId: runtime.id };
        }
    }
    return null;
}

function requireSupportedEffort(
    model: ComputerRuntime['models'][number] | null,
    modelId: string,
    effort: TaskReasoningEffort
) {
    if (!(model && modelReasoningEfforts(model).includes(effort))) {
        throw new TaskInvariantError(
            `The model "${modelId}" does not support ${agentReasoningEffortLabels[effort]} reasoning.`
        );
    }
}

function chooseCaptainRuntime(modelId: string, captain: CrewDefaults | null) {
    if (captain?.desiredModelId === modelId && captain.desiredRuntimeId) {
        return captain.desiredRuntimeId;
    }
    throw new TaskInvariantError(
        `Haus does not offer the model "${modelId}" right now. Pick a model the runner lists.`
    );
}
