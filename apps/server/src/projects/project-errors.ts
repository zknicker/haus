import type { ProjectErrorCode } from '@haus/api';

export class ProjectRefusalError extends Error {
    readonly code: ProjectErrorCode;

    constructor(code: ProjectErrorCode, message: string) {
        super(message);
        this.name = 'ProjectRefusalError';
        this.code = code;
    }
}

const keyMessages = {
    PROJECT_KEY_FIXED: () => 'Issues already carry this Project’s key, so it can no longer change.',
    TASK_KEY_TAKEN: (key: string) => `${key} is unavailable. Choose another project key.`,
};

export class ProjectKeyError extends ProjectRefusalError {
    constructor(code: keyof typeof keyMessages, key: string) {
        super(code, keyMessages[code](key));
        this.name = 'ProjectKeyError';
    }
}

export class ProjectHasAgentsError extends ProjectRefusalError {
    constructor(handles: readonly string[]) {
        super(
            'PROJECT_HAS_AGENTS',
            `Captains live in this Project: ${handles.map((handle) => `@${handle}`).join(', ')}. Move them to another Project first.`
        );
        this.name = 'ProjectHasAgentsError';
    }
}

export class ProjectNameTakenError extends ProjectRefusalError {
    constructor() {
        super('PROJECT_NAME_TAKEN', 'A Project already uses that name.');
        this.name = 'ProjectNameTakenError';
    }
}

export class ProjectNotFoundError extends Error {
    constructor(message = 'That Project does not exist on this Server.') {
        super(message);
        this.name = 'ProjectNotFoundError';
    }
}

export class ProjectArchivedError extends Error {
    constructor() {
        super('This Project is archived. Restore it before adding new work.');
        this.name = 'ProjectArchivedError';
    }
}

export class ProjectLifecycleDeniedError extends Error {
    constructor(message = 'Only a Server Owner or Admin can archive or delete a Project.') {
        super(message);
        this.name = 'ProjectLifecycleDeniedError';
    }
}

export function projectErrorData(error: { cause?: unknown }) {
    return {
        project:
            error.cause instanceof ProjectRefusalError ? { code: error.cause.code } : undefined,
    };
}
