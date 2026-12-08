export class TaskRefusalError extends Error {
    constructor(
        readonly code: 'TASK_ARCHIVED' | 'TASK_START_DRAFT_NOT_FOUND' | 'TASK_START_NOT_CAPTAIN',
        message: string
    ) {
        super(message);
        this.name = 'TaskRefusalError';
    }
}

export class TaskNotFoundError extends Error {
    constructor(message = 'No task exists with that id on this Server.') {
        super(message);
        this.name = 'TaskNotFoundError';
    }
}

export class TaskConflictError extends Error {
    constructor(current: number, expected: number) {
        super(`The task changed (version ${current}, expected ${expected}). Reload and retry.`);
        this.name = 'TaskConflictError';
    }
}

export class TaskInvariantError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'TaskInvariantError';
    }
}

export class TaskProjectNotHomeError extends Error {
    readonly nextAction: string;

    constructor(project: { channelName: string; homeAgentHandles: readonly string[] }) {
        const channel = `#${project.channelName}`;
        const agent = project.homeAgentHandles[0];
        super(
            `You start Tasks only in your Project, and ${channel} is another Project. Its Agent starts Tasks there.`
        );
        this.name = 'TaskProjectNotHomeError';
        this.nextAction = agent
            ? `@mention @${agent} in ${channel} with the request; it starts the Task.`
            : `@mention that Project's Agent in ${channel} with the request; it starts the Task.`;
    }
}

export class TaskProjectArchivedError extends Error {
    constructor() {
        super(
            'This Task’s Project is archived, so the Task stays archived. Restore the Project first.'
        );
        this.name = 'TaskProjectArchivedError';
    }
}

export function requireTaskPlace<Task extends { chatId: string | null }>(
    task: Task
): asserts task is Task & { chatId: string } {
    if (task.chatId === null) {
        throw new TaskInvariantError(
            'This Task is from before Tasks were places and is kept as read-only history.'
        );
    }
}

export function requireTaskVersion(current: number, expected: number): void {
    if (current !== expected) {
        throw new TaskConflictError(current, expected);
    }
}
